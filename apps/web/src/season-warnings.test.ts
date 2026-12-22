import type { SeasonEntry } from "@medalhang/shared";
import { describe, expect, it } from "vitest";
import { seasonWarnings } from "./season-warnings";

type Plan = {
  name: string;
  date: string;
  priority?: SeasonEntry["priority"];
  km?: number;
  status?: SeasonEntry["status"];
};

function entry({ name, date, priority = "B", km = 10, status = "planned" }: Plan): SeasonEntry {
  return {
    id: name,
    priority,
    targetTimeSec: null,
    status,
    visibility: "private",
    race: { id: name, slug: name, name, city: "Kyiv", startDate: date },
    distance: { id: name, label: `${km}K`, distanceM: km * 1000 },
  };
}

// Before every race below, unless a test says otherwise.
const TODAY = "2026-12-01";

const messages = (...plans: Plan[]) => seasonWarnings(plans.map(entry), TODAY);

describe("two A races close together", () => {
  it("warns when they are less than 4 weeks apart", () => {
    expect(
      messages(
        { name: "Kyiv", date: "2027-04-04", priority: "A" },
        { name: "Lviv", date: "2027-05-01", priority: "A" }, // 27 days
      ),
    ).toEqual([
      "Kyiv and Lviv are both A races, 27 days apart. Leave at least 4 weeks between A races.",
    ]);
  });
});

describe("marathon after marathon", () => {
  it("warns when they are 3 weeks apart or less, ultras included", () => {
    expect(
      messages(
        { name: "Kyiv", date: "2027-04-04", km: 42.195 },
        { name: "Trail", date: "2027-04-25", km: 50 }, // 21 days
      ),
    ).toEqual([
      "Kyiv and Trail are both marathons or longer, 21 days apart. Leave more than 3 weeks to recover.",
    ]);
  });
});

describe("no warning", () => {
  it.each<[string, Plan, Plan]>([
    [
      "A races exactly 4 weeks apart",
      { name: "a", date: "2027-04-04", priority: "A" },
      { name: "b", date: "2027-05-02", priority: "A" },
    ],
    [
      "marathons 22 days apart",
      { name: "a", date: "2027-04-04", km: 42.195 },
      { name: "b", date: "2027-04-26", km: 42.195 },
    ],
    [
      "an A race and a B race a week apart",
      { name: "a", date: "2027-04-04", priority: "A" },
      { name: "b", date: "2027-04-11", priority: "B" },
    ],
    [
      "a half marathon a week after a marathon",
      { name: "a", date: "2027-04-04", km: 42.195 },
      { name: "b", date: "2027-04-11", km: 21.097 },
    ],
    [
      "a race the runner did not start",
      { name: "a", date: "2027-04-04", priority: "A", status: "dns" },
      { name: "b", date: "2027-04-11", priority: "A" },
    ],
    [
      "both races already done: nothing left to change",
      { name: "a", date: "2027-04-04", priority: "A", status: "done" },
      { name: "b", date: "2027-04-11", priority: "A", status: "done" },
    ],
  ])("%s", (_name, first, second) => {
    expect(messages(first, second)).toEqual([]);
  });
});

it("still warns when only the first race is done: the second one is ahead", () => {
  expect(
    messages(
      { name: "a", date: "2027-04-04", km: 42.195, status: "done" },
      { name: "b", date: "2027-04-11", km: 42.195 },
    ),
  ).toHaveLength(1);
});

it.each([
  ["2027-04-04", "on the same day"],
  ["2027-04-05", "1 day apart"],
])("second A race on %s: says '%s'", (date, words) => {
  const [message] = messages(
    { name: "a", date: "2027-04-04", priority: "A" },
    { name: "b", date, priority: "A" },
  );
  expect(message).toContain(`both A races, ${words}.`);
});

describe("for one season", () => {
  const plans: Plan[] = [
    { name: "December", date: "2026-12-20", priority: "A" },
    { name: "January", date: "2027-01-10", priority: "A" },
  ];

  it.each([2026, 2027])("shows a pair across New Year in %i", (year) => {
    expect(seasonWarnings(plans.map(entry), TODAY, year)).toHaveLength(1);
  });

  it("leaves out pairs from other years", () => {
    expect(seasonWarnings(plans.map(entry), TODAY, 2028)).toEqual([]);
  });
});

describe("once the second race's date has passed", () => {
  const plans: Plan[] = [
    { name: "a", date: "2027-04-04", priority: "A" },
    { name: "b", date: "2027-04-18", priority: "A" },
  ];

  it("still warns on race day", () => {
    expect(seasonWarnings(plans.map(entry), "2027-04-18")).toHaveLength(1);
  });

  it("stops the day after, even if the status is still Planned", () => {
    expect(seasonWarnings(plans.map(entry), "2027-04-19")).toEqual([]);
  });
});
