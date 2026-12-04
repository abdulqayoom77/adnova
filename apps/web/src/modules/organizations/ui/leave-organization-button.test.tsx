// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LeaveOrganizationButton } from "./leave-organization-button";

const replace = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace, refresh }) }));

const ORG_ID = "0192f5b4-6c1a-7d3e-9a2b-1c2d3e4f5a6b";

afterEach(() => {
  vi.unstubAllGlobals();
  replace.mockReset();
  refresh.mockReset();
});

describe("LeaveOrganizationButton", () => {
  it("confirms, leaves and redirects to the overview", async () => {
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response(null, { status: 204 })),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<LeaveOrganizationButton organizationId={ORG_ID} organizationName="Acme" />);

    fireEvent.click(screen.getByRole("button", { name: "Leave organization" }));
    const dialog = screen.getByRole("dialog", { name: "Leave Acme?" });
    expect(dialog).toHaveTextContent("You lose access immediately.");
    fireEvent.click(within(dialog).getByRole("button", { name: "Leave organization" }));

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith("/app");
    });
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`/api/v1/organizations/${ORG_ID}/leave`);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ method: "POST" });
  });

  it("shows why leaving failed and stays on the page", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(
        Response.json(
          {
            success: false,
            error: { code: "CONFLICT", message: "An organization must keep at least one owner." },
          },
          { status: 409 },
        ),
      ),
    );
    render(<LeaveOrganizationButton organizationId={ORG_ID} organizationName="Acme" />);

    fireEvent.click(screen.getByRole("button", { name: "Leave organization" }));
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Leave organization" }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("at least one owner");
    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
  });
});
