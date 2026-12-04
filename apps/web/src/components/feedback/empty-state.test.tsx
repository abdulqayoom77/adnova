// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { Layers } from "lucide-react";
import { describe, expect, it } from "vitest";

import { EmptyState } from "./empty-state";

describe("EmptyState", () => {
  it("renders an accessible region with its guidance and action", () => {
    render(
      <EmptyState
        icon={Layers}
        title="No campaigns yet"
        description="Create your first campaign to get started."
        action={<button type="button">New campaign</button>}
      />,
    );

    const region = screen.getByRole("region", { name: "No campaigns yet" });
    expect(region).toHaveTextContent("Create your first campaign to get started.");
    expect(screen.getByRole("button", { name: "New campaign" })).toBeInTheDocument();
  });

  it("omits the action slot when no action is given", () => {
    render(<EmptyState icon={Layers} title="Empty" description="Nothing here." />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
