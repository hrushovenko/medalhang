import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { SeasonEntry } from "@medalhang/shared";
import { api } from "../api";
import { useMe } from "../auth";
import { ErrorCode } from "../components/FieldError";
import { formatDate, formatKm } from "../format";
import { useSeason } from "../season";
import { formText } from "../form";

const DISTANCE_PRESETS = [
  { value: "", label: "Any distance" },
  { value: "0-6", label: "Up to 5K" },
  { value: "9-11", label: "10K" },
  { value: "21-22", label: "Half marathon" },
  { value: "42-43", label: "Marathon" },
  { value: "43-1000", label: "Ultra" },
];

// "Races in 2027" for a whole calendar year, else the dates as given.
function dateRangeLabel(from: string | null, to: string | null): string {
  const year = from?.slice(0, 4);
  if (from && to && from === `${year}-01-01` && to === `${year}-12-31`) return `Races in ${year}`;
  if (from && to) return `Races from ${formatDate(from)} to ${formatDate(to)}`;
  return from ? `Races from ${formatDate(from)}` : `Races until ${formatDate(to ?? "")}`;
}

// Drops only the date range (and the page, which no longer applies): search and
// distance filters stay.
function withoutDates(params: URLSearchParams): string {
  const next = new URLSearchParams(params);
  for (const key of ["from", "to", "page"]) next.delete(key);
  const query = next.toString();
  return query ? `/?${query}` : "/";
}

export function RacesPage() {
  // Filters live in the URL: shareable links, back button works.
  const [params, setParams] = useSearchParams();

  const { data, error, isPending, isError, isFetching } = useQuery({
    queryKey: ["races", params.toString()],
    queryFn: () => api.races(params),
    placeholderData: keepPreviousData,
  });

  // Races already in the user's season get marked with the distance they run there (one
  // per race). The same cached query as on the race page; if it fails, no marks.
  const { data: me } = useMe();
  const season = useSeason(undefined, Boolean(me));
  const planned = new Map<string, SeasonEntry>();
  for (const e of (me && season.data) || []) planned.set(e.race.id, e);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const next = new URLSearchParams();
    const q = formText(form, "q").trim();
    const distance = formText(form, "distance");
    if (q) next.set("q", q);
    // The date range comes from a link (e.g. "Add a race" on the season page): keep it.
    for (const key of ["from", "to"]) {
      const value = params.get(key);
      if (value) next.set(key, value);
    }
    if (distance) {
      const [min, max] = distance.split("-");
      next.set("minKm", min!);
      next.set("maxKm", max!);
    }
    setParams(next);
  }

  const currentDistance =
    params.get("minKm") && params.get("maxKm")
      ? `${params.get("minKm")}-${params.get("maxKm")}`
      : "";

  return (
    <>
      <h1>Find your next race</h1>

      {/* key: re-mount on URL change so inputs reflect back/forward navigation */}
      <form key={params.toString()} className="filters" role="search" onSubmit={onSubmit}>
        <label>
          Race or city
          <input name="q" type="search" defaultValue={params.get("q") ?? ""} placeholder="Kyiv" />
        </label>
        <label>
          Distance
          <select name="distance" defaultValue={currentDistance}>
            {DISTANCE_PRESETS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="btn">
          Search
        </button>
      </form>

      {(params.get("from") || params.get("to")) && (
        <p className="muted">
          {dateRangeLabel(params.get("from"), params.get("to"))} ·{" "}
          <Link to={withoutDates(params)}>Show all dates</Link>
        </p>
      )}

      {isPending && <p>Loading races…</p>}
      {isError && (
        <p role="alert">
          Could not load races. Try again later.
          <ErrorCode error={error} />
        </p>
      )}

      {data && (
        <section aria-busy={isFetching} aria-labelledby="results-title">
          <h2 id="results-title" className="visually-hidden">
            Results
          </h2>
          <p className="muted" aria-live="polite">
            {data.total} {data.total === 1 ? "race" : "races"} found
          </p>
          <ul className="race-list">
            {data.items.map((race) => {
              const mine = planned.get(race.id);
              return (
                <li key={race.id} className={`card race-card${mine ? " race-card--planned" : ""}`}>
                  <h3>
                    <Link to={`/races/${race.slug}`}>{race.name}</Link>
                    {mine && (
                      <>
                        {" "}
                        <span className="planned-badge">
                          ✓ In your season · {mine.distance.label}
                        </span>
                      </>
                    )}
                  </h3>
                  <p className="muted">
                    <time dateTime={race.startDate}>{formatDate(race.startDate)}</time> ·{" "}
                    {race.city}
                  </p>
                  <ul className="chips" aria-label="Distances">
                    {race.distances.map((d) => {
                      const entry = mine?.distance.id === d.id ? mine : undefined;
                      return (
                        <li key={d.id} className={`chip${entry ? " chip--planned" : ""}`}>
                          {entry && <span aria-hidden="true">✓ </span>}
                          {d.label} <span className="chip__km">({formatKm(d.distanceM)})</span>
                          {entry && (
                            <>
                              {` · ${entry.priority}`}
                              <span className="visually-hidden">, in your season</span>
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
