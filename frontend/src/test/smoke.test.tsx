/** @format */

import { render, screen } from "@testing-library/react";
import { it, expect } from "vitest";

function SmokeComponent() {
  return (
    <main>
      <h1>Frontend test environment ready</h1>
    </main>
  );
}

it("renders a React component in jsdom", () => {
  render(<SmokeComponent />);

  expect(
    screen.getByRole("heading", {
      name: "Frontend test environment ready",
    }),
  ).toBeInTheDocument();
});
