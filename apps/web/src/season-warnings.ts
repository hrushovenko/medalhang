import type { SeasonEntry } from "@medalhang/shared";

const DAY_MS = 24 * 60 * 60 * 1000;
const A_RACE_GAP_DAYS = 28;
const MARATHON_RECOVERY_DAYS = 21;
// Ultras too: they take at least as long to recover from. 42.0, not 42.195: runners type
// distances by hand and may round them.
const MARATHON_M = 42_000;

// Dates are YYYY-MM-DD, which Date.parse reads as UTC: no daylight saving hour to lose.
const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / DAY_MS;

function apart(days: number): string {
  if (days === 0) return "on the same day";
  return days === 1 ? "1 day apart" : `${days} days apart`;
}

const inYear = (e: SeasonEntry, year: number) => e.race.startDate.startsWith(`${year}-`);
const isMarathon = (e: SeasonEntry) => e.distance.distanceM >= MARATHON_M;

/**
 * Races planned too close together. Pass every entry, sorted by date, not just one year's:
 * with `year`, the result has the pairs where at least one race is in that year, so a
 * December race still counts against a January one. `today` is YYYY-MM-DD.
 */
export function seasonWarnings(entries: SeasonEntry[], today: string, year?: number): string[] {
  const warnings: string[] = [];
  const started = entries.filter((e) => e.status !== "dns");
  started.forEach((first, i) => {
    for (const second of started.slice(i + 1)) {
      // The later race is over: too late for advice. By date too, because nothing moves an
      // entry out of "planned" when its race day passes.
      if (second.status === "done" || second.race.startDate < today) continue;
      if (year !== undefined && !inYear(first, year) && !inYear(second, year)) continue;
      const days = daysBetween(first.race.startDate, second.race.startDate);
      const names = `${first.race.name} and ${second.race.name}`;
      if (first.priority === "A" && second.priority === "A" && days < A_RACE_GAP_DAYS) {
        warnings.push(
          `${names} are both A races, ${apart(days)}. Leave at least 4 weeks between A races.`,
        );
      }
      if (isMarathon(first) && isMarathon(second) && days <= MARATHON_RECOVERY_DAYS) {
        warnings.push(
          `${names} are both marathons or longer, ${apart(days)}. Leave more than 3 weeks to recover.`,
        );
      }
    }
  });
  return warnings;
}
