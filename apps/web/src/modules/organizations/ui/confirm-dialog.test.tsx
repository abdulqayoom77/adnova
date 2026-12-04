// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ConfirmDialog } from "./confirm-dialog";

function renderDialog(overrides: Partial<Parameters<typeof ConfirmDialog>[0]> = {}) {
  const onOpenChange = vi.fn();
  const onConfirm = vi.fn();
  render(
    <ConfirmDialog
      open
      onOpenChange={onOpenChange}
      title="Remove Ana?"
      description="Ana loses access immediately."
      confirmLabel="Remove member"
      pending={false}
      error={null}
      onConfirm={onConfirm}
      {...overrides}
    />,
  );
  return { onOpenChange, onConfirm };
}

describe("ConfirmDialog", () => {
  it("names the dialog after its title and confirms on request", () => {
    const { onConfirm } = renderDialog();
    const dialog = screen.getByRole("dialog", { name: "Remove Ana?" });
    expect(dialog).toHaveTextContent("Ana loses access immediately.");
    fireEvent.click(screen.getByRole("button", { name: "Remove member" }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("cancels without confirming", () => {
    const { onOpenChange, onConfirm } = renderDialog();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("disables both actions and ignores dismissal while pending", () => {
    const { onOpenChange } = renderDialog({ pending: true });
    expect(screen.getByRole("button", { name: "Remove member" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("shows an error as an alert", () => {
    renderDialog({ error: "You can only manage members ranked below you." });
    expect(screen.getByRole("alert")).toHaveTextContent("ranked below you");
  });
});
