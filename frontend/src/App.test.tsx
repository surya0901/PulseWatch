import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "./App";
import fixture from "../public/data/demo.json";
import { markReviewed } from "./data";
vi.mock("./data", () => ({
  local: false,
  loadData: vi.fn(async () => structuredClone(fixture)),
  markReviewed: vi.fn(async () => {}),
  subscribe: vi.fn(),
}));

// jsdom has no matchMedia, which the app reads as "keep still": it opens on 60 events, paused.
beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
afterEach(() => vi.useRealTimers());

const headline = () => screen.getByRole("heading", { level: 1 }).textContent;
const open = async () => {
  render(<App />);
  await screen.findByRole("heading", { level: 1 });
};
const list = () => screen.getByRole("region", { name: "Circled events" });

it("opens on the first 60 events and says how many look off", async () => {
  await open();
  expect(headline()).toBe("60 events so far. 7 look off.");
  expect(within(list()).getAllByRole("listitem")).toHaveLength(7);
  expect(screen.getByText(/Everything here is simulated/)).toBeInTheDocument();
});

it("moves only while playing, and starts over", async () => {
  await open();
  fireEvent.click(screen.getByRole("button", { name: "Play" }));
  act(() => void vi.advanceTimersByTime(4000));
  const count = Number(headline()!.split(" ")[0]);
  expect(count).toBeGreaterThan(61);
  expect(count).toBeLessThan(75);
  fireEvent.click(screen.getByRole("button", { name: "Pause" }));
  act(() => void vi.advanceTimersByTime(3000));
  expect(Number(headline()!.split(" ")[0])).toBe(count);
  fireEvent.click(screen.getByRole("button", { name: "Start over" }));
  expect(headline()).toMatch(/^60 events/);
});

it("explains the event that was picked and lets it be checked", async () => {
  await open();
  fireEvent.click(within(list()).getAllByRole("button")[6]);
  const reading = screen.getByRole("region", { name: "Selected event" });
  expect(within(reading).getByText("This API request took 2,800 ms. Normally it is under 266 ms.")).toBeInTheDocument();
  await act(async () => void fireEvent.click(within(reading).getByRole("button", { name: "Mark as checked" })));
  expect(markReviewed).toHaveBeenCalled();
  expect(within(reading).getByRole("button", { name: /Undo/ })).toBeInTheDocument();
  expect(within(list()).getByText("6 to check")).toBeInTheDocument();
});

it("shows one line at a time", async () => {
  await open();
  fireEvent.click(screen.getByRole("button", { name: "Payments" }));
  const rows = within(list()).getAllByRole("listitem");
  expect(rows).toHaveLength(2);
  rows.forEach((row) => expect(row).toHaveTextContent("Sample transfer"));
  fireEvent.click(screen.getByRole("button", { name: "Payments" }));
  expect(within(list()).getAllByRole("listitem")).toHaveLength(7);
});

it("reports the test results, false alarms included", async () => {
  await open();
  expect(screen.getByText(/caught all 100 and wrongly circled 19/)).toBeInTheDocument();
});
