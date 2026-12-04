import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { ErrorCode } from "../components/FieldError";
import { formatDate, formatKm } from "../format";

const DISTANCE_PRESETS = [
  { value: "", label: "Any distance" },
  { value: "0-6", label: "Up to 5K" },
  { value: "9-11", label: "10K" },
  { value: "21-22", label: "Half marathon" },
  { value: "42-43", label: "Marathon" },
  { value: "43-1000", label: "Ultra" },
];

export function RacesPage() {
  // Filters live in the URL: shareable links, back button works.
  const [params, setParams] = useSearchParams();

  const { data, error, isPending, isError, isFetching } = useQuery({
    queryKey: ["races", params.toString()],
    queryFn: () => api.races(params),
    placeholderData: keepPreviousData,
  });

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const next = new URLSearchParams();
    const q = String(form.get("q") ?? "").trim();
    const distance = String(form.get("distance") ?? "");
    if (q) next.set("q", q);
    if (distance) {
      const [min, max] = distance.split("-");
      next.set("minKm", min!);
      next.set("maxKm", max!);
    }
    setParams(next);
  }

  const currentDistance =
    params.get("minKm") && params.get("maxKm") ? `${params.get("minKm")}-${params.get("maxKm")}` : "";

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
            {data.items.map((race) => (
              <li key={race.id} className="card race-card">
                <h3>
                  <Link to={`/races/${race.slug}`}>{race.name}</Link>
                </h3>
                <p className="muted">
                  <time dateTime={race.startDate}>{formatDate(race.startDate)}</time> · {race.city}
                </p>
                <ul className="chips" aria-label="Distances">
                  {race.distances.map((d) => (
                    <li key={d.id} className="chip">
                      {d.label} <span className="muted">({formatKm(d.distanceM)})</span>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
