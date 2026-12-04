// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AcceptInvitationPanel } from "./accept-invitation-panel";

const TOKEN = "a".repeat(43);

beforeEach(() => {
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/invite");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AcceptInvitationPanel", () => {
  it("explains a link without a token", async () => {
    render(<AcceptInvitationPanel signedInEmail="ana@example.com" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("incomplete");
  });

  it("takes the token out of the address bar and asks visitors to sign in first", async () => {
    window.history.replaceState(null, "", `/invite#token=${TOKEN}`);
    render(<AcceptInvitationPanel signedInEmail={null} />);

    expect(await screen.findByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/sign-in?next=%2Finvite",
    );
    expect(screen.getByRole("link", { name: "Create account" })).toHaveAttribute(
      "href",
      "/sign-up?next=%2Finvite",
    );
    expect(window.location.hash).toBe("");
    expect(window.sessionStorage.getItem("adnova.invitation-token")).toBe(TOKEN);
  });

  it("accepts with the stored token after sign-in and links to the team", async () => {
    window.sessionStorage.setItem("adnova.invitation-token", TOKEN);
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        Response.json({
          success: true,
          data: { organizationId: "org-1", organizationName: "Acme", role: "MEMBER" },
          meta: {},
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(<AcceptInvitationPanel signedInEmail="ana@example.com" />);

    expect(await screen.findByText("ana@example.com")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Accept invitation" }));

    expect(await screen.findByRole("status")).toHaveTextContent("You joined Acme.");
    expect(screen.getByRole("link", { name: "Go to the team" })).toHaveAttribute(
      "href",
      "/app/team?org=org-1",
    );
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("/api/v1/invitations/accept");
    expect(init?.body).toBe(JSON.stringify({ token: TOKEN }));
    expect(window.sessionStorage.getItem("adnova.invitation-token")).toBeNull();
  });

  it("shows why an invitation cannot be accepted", async () => {
    window.history.replaceState(null, "", `/invite#token=${TOKEN}`);
    vi.stubGlobal("fetch", () =>
      Promise.resolve(
        Response.json(
          {
            success: false,
            error: {
              code: "FORBIDDEN",
              message: "This invitation was sent to a different email address.",
            },
          },
          { status: 403 },
        ),
      ),
    );
    render(<AcceptInvitationPanel signedInEmail="mallory@example.com" />);

    fireEvent.click(await screen.findByRole("button", { name: "Accept invitation" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("different email address");
  });

  it("ignores malformed tokens", async () => {
    window.history.replaceState(null, "", "/invite#token=short");
    render(<AcceptInvitationPanel signedInEmail="ana@example.com" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("incomplete");
  });
});
