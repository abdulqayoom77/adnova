// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ReissueInvitationButton } from "./reissue-invitation-button";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const ORG_ID = "0192f5b4-6c1a-7d3e-9a2b-1c2d3e4f5a6b";
const INVITATION_ID = "0192f5b4-6c1a-7d3e-9a2b-000000000001";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ReissueInvitationButton", () => {
  it("has an accessible name that identifies the invitation", () => {
    render(
      <ReissueInvitationButton
        organizationId={ORG_ID}
        invitationId={INVITATION_ID}
        email="ana@example.com"
      />,
    );
    expect(
      screen.getByRole("button", { name: "Re-issue link for ana@example.com" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("issues a new link and shows it once in the dialog", async () => {
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        Response.json({
          success: true,
          data: {
            invitation: {
              id: INVITATION_ID,
              email: "ana@example.com",
              role: "MEMBER",
              status: "PENDING",
              expiresAt: "2026-12-11T12:00:00.000Z",
              createdAt: "2026-12-04T12:00:00.000Z",
            },
            inviteUrl: "https://adnova.vercel.app/invite#token=new",
            emailDelivery: "disabled",
          },
          meta: {},
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(
      <ReissueInvitationButton
        organizationId={ORG_ID}
        invitationId={INVITATION_ID}
        email="ana@example.com"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Re-issue link for ana@example.com" }));

    await screen.findByRole("dialog", { name: "Invitation link" });
    expect(screen.getByLabelText("Invite link")).toHaveValue(
      "https://adnova.vercel.app/invite#token=new",
    );
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      `/api/v1/organizations/${ORG_ID}/invitations/${INVITATION_ID}/reissue`,
    );
    expect(refresh).toHaveBeenCalled();
  });

  it("reports errors without opening the dialog", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("offline")));
    render(
      <ReissueInvitationButton
        organizationId={ORG_ID}
        invitationId={INVITATION_ID}
        email="ana@example.com"
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Re-issue link for ana@example.com" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Network error");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
