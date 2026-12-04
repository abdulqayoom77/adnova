// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MemberRoleSelect } from "./member-role-select";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const ORG_ID = "0192f5b4-6c1a-7d3e-9a2b-1c2d3e4f5a6b";
const USER_ID = "0192f5b4-6c1a-7d3e-9a2b-000000000005";

afterEach(() => {
  vi.unstubAllGlobals();
  refresh.mockReset();
});

function renderSelect() {
  render(
    <MemberRoleSelect
      organizationId={ORG_ID}
      userId={USER_ID}
      name="Ana Lima"
      currentRole="MEMBER"
      roles={["MANAGER"]}
    />,
  );
  return screen.getByLabelText("Role for Ana Lima");
}

describe("MemberRoleSelect", () => {
  it("lists the current role and the assignable ones", () => {
    const select = renderSelect();
    expect(select).toHaveValue("MEMBER");
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Member",
      "Manager",
    ]);
  });

  it("saves a new role and refreshes the page", async () => {
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        Response.json({
          success: true,
          data: {
            userId: USER_ID,
            name: "Ana Lima",
            email: "ana@example.com",
            role: "MANAGER",
            status: "ACTIVE",
          },
          meta: {},
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    const select = renderSelect();

    fireEvent.change(select, { target: { value: "MANAGER" } });

    expect(await screen.findByRole("status")).toHaveTextContent("Role updated.");
    expect(select).toHaveValue("MANAGER");
    expect(refresh).toHaveBeenCalled();
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`/api/v1/organizations/${ORG_ID}/members/${USER_ID}`);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "PATCH",
      body: JSON.stringify({ role: "MANAGER" }),
    });
  });

  it("reverts and explains when the change is refused", async () => {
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
    const select = renderSelect();

    fireEvent.change(select, { target: { value: "MANAGER" } });

    expect(await screen.findByRole("alert")).toHaveTextContent("ranked below you");
    await waitFor(() => {
      expect(select).toHaveValue("MEMBER");
    });
    expect(select).toHaveAttribute("aria-invalid", "true");
    expect(refresh).not.toHaveBeenCalled();
  });
});
