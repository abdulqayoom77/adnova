// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RemoveMemberButton } from "./remove-member-button";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const ORG_ID = "0192f5b4-6c1a-7d3e-9a2b-1c2d3e4f5a6b";
const USER_ID = "0192f5b4-6c1a-7d3e-9a2b-000000000005";

afterEach(() => {
  vi.unstubAllGlobals();
  refresh.mockReset();
});

function renderButton() {
  render(
    <RemoveMemberButton
      organizationId={ORG_ID}
      organizationName="Acme"
      userId={USER_ID}
      name="Ana Lima"
    />,
  );
}

describe("RemoveMemberButton", () => {
  it("asks for confirmation before removing", () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    renderButton();

    fireEvent.click(screen.getByRole("button", { name: "Remove Ana Lima" }));
    expect(screen.getByRole("dialog", { name: "Remove Ana Lima?" })).toHaveTextContent(
      "Ana Lima loses access to Acme immediately.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("removes the member on confirm and refreshes the page", async () => {
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response(null, { status: 204 })),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderButton();

    fireEvent.click(screen.getByRole("button", { name: "Remove Ana Lima" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove member" }));

    await waitFor(() => {
      expect(refresh).toHaveBeenCalled();
    });
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`/api/v1/organizations/${ORG_ID}/members/${USER_ID}`);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ method: "DELETE" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("keeps the dialog open and shows the API's message on failure", async () => {
    vi.stubGlobal("fetch", () =>
      Promise.resolve(
        Response.json(
          {
            success: false,
            error: { code: "CONFLICT", message: "You can only manage members ranked below you." },
          },
          { status: 409 },
        ),
      ),
    );
    renderButton();

    fireEvent.click(screen.getByRole("button", { name: "Remove Ana Lima" }));
    fireEvent.click(screen.getByRole("button", { name: "Remove member" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("ranked below you");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(refresh).not.toHaveBeenCalled();
  });
});
