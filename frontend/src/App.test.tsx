import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
  within,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import App from "./App";
import fixture from "../public/data/demo.json";
vi.mock("./data", () => ({
  local: false,
  loadData: vi.fn(async () => structuredClone(fixture)),
  markReviewed: vi.fn(async () => {}),
  subscribe: vi.fn(),
}));
afterEach(() => vi.useRealTimers());
it("clearly labels demo data and starts paused", async () => {
  render(<App />);
  expect(await screen.findByText("Demo data")).toBeInTheDocument();
  expect(
    await screen.findByRole("button", { name: /Start simulation/ }),
  ).toBeInTheDocument();
  expect(screen.getByText("Simulator paused")).toBeInTheDocument();
});
it("filters events and supports reviewing an alert", async () => {
  render(<App />);
  await screen.findByRole("button", { name: /Start simulation/ });
  fireEvent.change(screen.getByLabelText("Event type"), {
    target: { value: "login" },
  });
  await waitFor(() => {
    const rows = document.querySelectorAll(".event-row");
    expect(rows.length).toBeGreaterThan(0);
    rows.forEach((row) =>
      expect(
        within(row as HTMLElement).getAllByText("Login")[0],
      ).toBeInTheDocument(),
    );
  });
  fireEvent.click(screen.getByRole("button", { name: "Acknowledge alert" }));
  await screen.findByRole("button", { name: "Reopen alert" });
});
it("advances only when running and reset restores initial events", async () => {
  render(<App />);
  await screen.findByRole("button", { name: /Start simulation/ });
  vi.useFakeTimers();
  fireEvent.click(screen.getByRole("button", { name: /Start simulation/ }));
  act(() => vi.advanceTimersByTime(3000));
  expect(screen.getByText("Sample sequence · 62 / 360")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Pause/ }));
  act(() => vi.advanceTimersByTime(3000));
  expect(screen.getByText("Sample sequence · 62 / 360")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Reset simulation" }));
  expect(screen.getByText("Sample sequence · 60 / 360")).toBeInTheDocument();
});
it("shows calculated analytics and honest model limitations", async () => {
  render(<App />);
  await screen.findByRole("button", { name: /Start simulation/ });
  fireEvent.click(screen.getByRole("button", { name: /Analytics/ }));
  expect(
    screen.getByText("All 60 observed events. No filters applied."),
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /The model/ }));
  expect(screen.getByText("Synthetic holdout")).toBeInTheDocument();
});

it("searches synthetic sources and clears the query", async () => {
  render(<App />);
  await screen.findByRole("button", { name: /Start simulation/ });
  fireEvent.change(screen.getByLabelText("Search events"), {
    target: { value: "sim-auth" },
  });
  const rows = document.querySelectorAll(".event-row");
  expect(rows.length).toBeGreaterThan(0);
  rows.forEach((row) =>
    expect(
      within(row as HTMLElement).getByText("sim-auth"),
    ).toBeInTheDocument(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
  expect(screen.getByLabelText("Search events")).toHaveValue("");
});
