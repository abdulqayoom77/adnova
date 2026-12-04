// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { IssuedInvitationDto } from "../infrastructure/invitations-client";

import { InvitationLinkDialog } from "./invitation-link-dialog";

const issued: IssuedInvitationDto = {
  invitation: {
    id: "inv-1",
    email: "ana@example.com",
    role: "MEMBER",
    status: "PENDING",
    expiresAt: "2026-12-11T12:00:00.000Z",
    createdAt: "2026-12-04T12:00:00.000Z",
  },
  inviteUrl: "https://adnova.vercel.app/invite#token=abc",
  emailDelivery: "disabled",
};

describe("InvitationLinkDialog", () => {
  it("is closed without an issued invitation", () => {
    render(<InvitationLinkDialog issued={null} onOpenChange={vi.fn()} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows the link, the expiry and that it is shown only once", () => {
    render(<InvitationLinkDialog issued={issued} onOpenChange={vi.fn()} />);

    const dialog = screen.getByRole("dialog", { name: "Invitation link" });
    expect(screen.getByLabelText("Invite link")).toHaveValue(issued.inviteUrl);
    expect(screen.getByLabelText("Invite link")).toHaveAttribute("readonly");
    expect(dialog).toHaveTextContent("ana@example.com");
    expect(dialog).toHaveTextContent("2026");
    expect(dialog).toHaveTextContent("This link is shown only once.");
    expect(dialog).not.toHaveTextContent("We also emailed");
  });

  it("copies the link and announces it", async () => {
    const writeToClipboard = vi.fn(() => Promise.resolve());
    render(
      <InvitationLinkDialog
        issued={issued}
        onOpenChange={vi.fn()}
        writeToClipboard={writeToClipboard}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Copy" }));

    expect(writeToClipboard).toHaveBeenCalledWith(issued.inviteUrl);
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Link copied to the clipboard.");
    });
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
  });

  it("selects the link for manual copying when the clipboard is unavailable", async () => {
    render(
      <InvitationLinkDialog
        issued={issued}
        onOpenChange={vi.fn()}
        writeToClipboard={() => Promise.reject(new Error("denied"))}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Copy" }));

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("copy it by hand");
    });
  });

  it("mentions the email when it was also sent", () => {
    render(
      <InvitationLinkDialog issued={{ ...issued, emailDelivery: "sent" }} onOpenChange={vi.fn()} />,
    );
    expect(screen.getByRole("dialog")).toHaveTextContent("We also emailed the invitation");
  });

  it("closes with Done and with the Escape key", () => {
    const onOpenChange = vi.fn();
    const { rerender } = render(
      <InvitationLinkDialog issued={issued} onOpenChange={onOpenChange} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(onOpenChange).toHaveBeenLastCalledWith(false);

    rerender(<InvitationLinkDialog issued={issued} onOpenChange={onOpenChange} />);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onOpenChange).toHaveBeenCalledTimes(2);
  });
});
