import { formatDuration } from "./format";

/** Average pace for a target time, e.g. "4:59 /km". */
export function formatPace(targetSec: number, distanceM: number): string {
  return `${formatDuration(Math.round(targetSec / (distanceM / 1000)))} /km`;
}

export type Split = { distanceM: number; timeSec: number };

/** Time to pass each mark when running the whole race at one pace. The last row is the finish. */
export function evenSplits(targetSec: number, distanceM: number): Split[] {
  const stepM = distanceM <= 10_000 ? 1000 : distanceM <= 50_000 ? 5000 : 10_000;
  const splits: Split[] = [];
  for (let m = stepM; m < distanceM; m += stepM) {
    // From the start each time, not by adding rounded splits: rounding errors would pile up.
    splits.push({ distanceM: m, timeSec: Math.round((targetSec * m) / distanceM) });
  }
  splits.push({ distanceM, timeSec: targetSec });
  return splits;
}
