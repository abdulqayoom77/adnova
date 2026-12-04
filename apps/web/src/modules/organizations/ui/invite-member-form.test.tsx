// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InviteMemberForm } from "./invite-member-form";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const ORG_ID = "0192f5b4-6c1a-7d3e-9a2b-1c2d3e4f5a6b";

const issuedBody = {
  success: true,
  data: {
    invitation: {
      id: "inv-1",
      email: "ana@example.com",
      role: "MANAGER",
      status: "PENDING",
      expiresAt: "2026-12-11T12:00:00.000Z",
      createdAt: "2026-12-04T12:00:00.000Z",
    },
    inviteUrl: "https://adnova.vercel.app/invite#token=abc",
    emailDelivery: "disabled",
  },
  meta: {},
};

afterEach(() => {
  vi.unstubAllGlobals();
});

function fill(email: string, role = "MEMBER") {
  fireEvent.change(screen.getByLabelText("Email address"), { target: { value: email } });
  fireEvent.change(screen.getByLabelText("Role"), { target: { value: role } });
}

describe("InviteMemberForm", () => {
  it("offers only the roles it is given, defaulting to Member", () => {
    render(<InviteMemberForm organizationId={ORG_ID} roles={["MANAGER", "MEMBER"]} />);
    const select = screen.getByLabelText("Role");
    expect(select).toHaveValue("MEMBER");
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Manager",
      "Member",
    ]);
  });

  it("validates the email before calling the API", () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    render(<InviteMemberForm organizationId={ORG_ID} roles={["MEMBER"]} />);

    fill("not-an-email");
    fireEvent.click(screen.getByRole("button", { name: "Create invite link" }));

    expect(screen.getByRole("alert")).toHaveTextContent("must be a valid email address");
    expect(screen.getByLabelText("Email address")).toHaveAttribute("aria-invalid", "true");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("creates the invitation and opens the one-time link dialog", async () => {
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(Response.json(issuedBody, { status: 201 })),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<InviteMemberForm organizationId={ORG_ID} roles={["MANAGER", "MEMBER"]} />);

    fill(" Ana@Example.com ", "MANAGER");
    fireEvent.click(screen.getByRole("button", { name: "Create invite link" }));

    const dialog = await screen.findByRole("dialog", { name: "Invitation link" });
    expect(screen.getByLabelText("Invite link")).toHaveValue(issuedBody.data.inviteUrl);
    expect(dialog).toHaveTextContent("shown only once");
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`/api/v1/organizations/${ORG_ID}/invitations`);
    expect(JSON.parse(typeof init?.body === "string" ? init.body : "")).toEqual({
      email: "ana@example.com",
      role: "MANAGER",
    });
    expect(refresh).toHaveBeenCalled();
  });

  it("shows the API's message on failure and keeps the form usable", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(
        Response.json(
          {
            success: false,
            error: { code: "CONFLICT", message: "This person is already a member" },
          },
          { status: 409 },
        ),
      ),
    );
    render(<InviteMemberForm organizationId={ORG_ID} roles={["MEMBER"]} />);

    fill("ana@example.com");
    fireEvent.click(screen.getByRole("button", { name: "Create invite link" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("This person is already a member");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Create invite link" })).toBeEnabled();
    });
  });
});
