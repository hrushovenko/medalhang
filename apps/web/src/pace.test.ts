import { describe, expect, it } from "vitest";
import { evenSplits, formatPace } from "./pace";

describe("formatPace", () => {
  // Expected values from published marathon pace charts.
  it.each([
    ["3:30 marathon", 3.5 * 3600, 42195, "4:59 /km"],
    ["4:00 marathon", 4 * 3600, 42195, "5:41 /km"],
    ["50:00 10K", 50 * 60, 10000, "5:00 /km"],
  ])("%s", (_name, targetSec, distanceM, pace) => {
    expect(formatPace(targetSec, distanceM)).toBe(pace);
  });
});

describe("evenSplits", () => {
  const rows = (targetSec: number, distanceM: number) =>
    evenSplits(targetSec, distanceM).map((s) => [s.distanceM, s.timeSec]);

  it("gives every kilometre up to 10 km", () => {
    expect(rows(25 * 60, 5000)).toEqual([
      [1000, 300],
      [2000, 600],
      [3000, 900],
      [4000, 1200],
      [5000, 1500],
    ]);
  });

  it("gives every 5 km for a marathon and ends exactly on the target", () => {
    const splits = rows(3.5 * 3600, 42195);
    expect(splits.map(([m]) => m)).toEqual([
      5000, 10000, 15000, 20000, 25000, 30000, 35000, 40000, 42195,
    ]);
    // 24:53 at 5 km, 3:19:05 at 40 km: each split is rounded on its own, so errors don't add up.
    expect(splits[0]).toEqual([5000, 1493]);
    expect(splits[7]).toEqual([40000, 11945]);
    expect(splits[8]).toEqual([42195, 12600]);
  });

  it("gives every 10 km for an ultra longer than 50 km", () => {
    expect(rows(10 * 3600, 100000).map(([m]) => m)).toEqual([
      10000, 20000, 30000, 40000, 50000, 60000, 70000, 80000, 90000, 100000,
    ]);
  });

  it("gives only the finish for a race shorter than a kilometre", () => {
    expect(rows(90, 400)).toEqual([[400, 90]]);
  });
});
