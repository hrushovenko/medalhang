import { type FormEvent, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { entryStatusSchema, prioritySchema, type SeasonEntry } from "@medalhang/shared";
import { useMe } from "../auth";
import { ErrorCode, fieldError, FormError } from "../components/FieldError";
import { targetSeconds, TimeFields } from "../components/TimeFields";
import { formatDate, formatDuration, formatKm, formatMonth, today } from "../format";
import { evenSplits, formatPace } from "../pace";
import {
  useDeleteSeasonEntry,
  usePendingSeasonUpdates,
  useSeason,
  useUpdateSeasonEntry,
} from "../season";
import { PRIORITY_LABELS, STATUS_LABELS } from "../season-labels";
import { seasonWarnings } from "../season-warnings";

// The year lives in the URL (?year=2027): links to a season are shareable and Back works.
function yearFrom(params: URLSearchParams): number {
  const year = Number(params.get("year"));
  return Number.isInteger(year) && year >= 2000 && year <= 2100 ? year : new Date().getFullYear();
}

// Entries come sorted by date, so months come out in order.
function groupByMonth(entries: SeasonEntry[]): [string, SeasonEntry[]][] {
  const months = new Map<string, SeasonEntry[]>();
  for (const e of entries) {
    const key = e.race.startDate.slice(0, 7);
    months.set(key, [...(months.get(key) ?? []), e]);
  }
  return [...months];
}

// Its own mutation, separate from the priority/status selects: a later change on another
// entry can't take over its onSuccess (closing the editor) or hide its error.
function TargetEditor({ entry, onDone }: { entry: SeasonEntry; onDone: () => void }) {
  const save = useUpdateSeasonEntry();

  // Empty fields clear the target (null), as the API allows.
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const input = { targetTimeSec: targetSeconds(new FormData(e.currentTarget)) };
    save.mutate({ id: entry.id, input }, { onSuccess: onDone });
  }

  return (
    <form className="form" onSubmit={onSubmit}>
      <TimeFields
        legend="Target time (leave empty for none)"
        distanceM={entry.distance.distanceM}
        defaultSec={entry.targetTimeSec}
        error={fieldError(save.error, "targetTimeSec")}
      />
      <FormError error={save.error} />
      <div className="season-entry__controls">
        <button type="submit" className="btn" disabled={save.isPending}>
          Save target
        </button>
        <button type="button" className="btn btn--ghost" onClick={onDone}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function Splits({
  name,
  targetSec,
  distanceM,
}: {
  name: string;
  targetSec: number;
  distanceM: number;
}) {
  return (
    <details>
      <summary>Splits</summary>
      <table className="splits" aria-label={`Splits for ${name}`}>
        <thead>
          <tr>
            <th scope="col">Distance</th>
            <th scope="col">Time</th>
          </tr>
        </thead>
        <tbody>
          {evenSplits(targetSec, distanceM).map((s) => (
            <tr key={s.distanceM}>
              <th scope="row">{formatKm(s.distanceM)}</th>
              <td>{formatDuration(s.timeSec)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

export function SeasonPage() {
  const { data: me, isPending: mePending, error: meError } = useMe();
  const [params, setParams] = useSearchParams();
  const year = yearFrom(params);
  const season = useSeason(year, Boolean(me));
  // Every year, for the warnings: a December race can be too close to a January one.
  const allYears = useSeason(undefined, Boolean(me));
  const update = useUpdateSeasonEntry();
  const pending = usePendingSeasonUpdates();
  const remove = useDeleteSeasonEntry();
  // One target editor open at a time: its Hours/Minutes/Seconds labels stay unique.
  const [editing, setEditing] = useState<string | null>(null);

  if (mePending) return <p>Loading…</p>;
  // A failed /me is not "logged out": say so instead of sending the user to log in.
  if (meError) {
    return (
      <p role="alert">
        Could not check your login. Try again later.
        <ErrorCode error={meError} />
      </p>
    );
  }
  if (!me) return <Navigate to="/login" replace />;

  const goTo = (y: number) => setParams({ year: String(y) });

  // While a change is in flight, show the chosen value; if the server rejects it, the
  // select falls back to the stored one on its own (optimistic UI without copying state).
  function shown(entry: SeasonEntry) {
    const change = pending.get(entry.id) ?? {};
    return {
      priority: change.priority ?? entry.priority,
      status: change.status ?? entry.status,
    };
  }

  const warnings = seasonWarnings(allYears.data ?? [], today(), year);

  function content() {
    if (season.isPending) return <p>Loading…</p>;
    if (season.error) {
      return (
        <p role="alert">
          Could not load your season.
          <ErrorCode error={season.error} />
        </p>
      );
    }
    if (season.data.length === 0) {
      return (
        <p>
          No races planned for {year} yet. <Link to="/">Find a race</Link>
        </p>
      );
    }
    return groupByMonth(season.data).map(([month, entries]) => (
      <section key={month} aria-labelledby={`month-${month}`}>
        <h2 id={`month-${month}`}>{formatMonth(month)}</h2>
        <ul className="season-list">
          {entries.map((e) => {
            const name = `${e.race.name} ${e.distance.label}`;
            const value = shown(e);
            return (
              <li
                key={e.id}
                className={`card season-entry season-entry--${e.priority.toLowerCase()}`}
              >
                <div>
                  <time dateTime={e.race.startDate} className="muted">
                    {formatDate(e.race.startDate)}
                  </time>
                  <h3>
                    <span
                      className={`priority-badge priority-badge--${e.priority.toLowerCase()}`}
                      aria-hidden="true"
                    >
                      {e.priority}
                    </span>{" "}
                    <Link to={`/races/${e.race.slug}`}>{e.race.name}</Link>
                  </h3>
                  <p className="muted">
                    {e.distance.label} · {formatKm(e.distance.distanceM)} · {e.race.city}
                    {e.targetTimeSec !== null &&
                      ` · target ${formatDuration(e.targetTimeSec)} (${formatPace(e.targetTimeSec, e.distance.distanceM)})`}
                  </p>
                  {e.targetTimeSec !== null && (
                    <Splits
                      name={name}
                      targetSec={e.targetTimeSec}
                      distanceM={e.distance.distanceM}
                    />
                  )}
                  {editing === e.id ? (
                    <TargetEditor entry={e} onDone={() => setEditing(null)} />
                  ) : (
                    <button
                      type="button"
                      className="btn btn--ghost"
                      aria-label={`Edit target time for ${name}`}
                      onClick={() => setEditing(e.id)}
                    >
                      {e.targetTimeSec === null ? "Set target" : "Edit target"}
                    </button>
                  )}
                </div>
                <div className="season-entry__controls">
                  <label>
                    Priority
                    <select
                      aria-label={`Priority for ${name}`}
                      value={value.priority}
                      onChange={(ev) =>
                        update.mutate({
                          id: e.id,
                          input: { priority: prioritySchema.parse(ev.target.value) },
                        })
                      }
                    >
                      {prioritySchema.options.map((p) => (
                        <option key={p} value={p}>
                          {PRIORITY_LABELS[p]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Status
                    <select
                      aria-label={`Status for ${name}`}
                      value={value.status}
                      onChange={(ev) =>
                        update.mutate({
                          id: e.id,
                          input: { status: entryStatusSchema.parse(ev.target.value) },
                        })
                      }
                    >
                      {entryStatusSchema.options.map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABELS[s]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    aria-label={`Remove ${name} from season`}
                    disabled={remove.isPending && remove.variables === e.id}
                    onClick={() => remove.mutate(e.id)}
                  >
                    Remove
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    ));
  }

  return (
    <>
      <h1>My {year} season</h1>
      <div className="season-toolbar">
        <nav aria-label="Season year" className="year-nav">
          <button type="button" className="btn btn--ghost" onClick={() => goTo(year - 1)}>
            ← {year - 1}
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => goTo(year + 1)}>
            {year + 1} →
          </button>
        </nav>
        {/* Races are added from a race page: this opens the list filtered to this year. */}
        <Link className="btn" to={`/?from=${year}-01-01&to=${year}-12-31`}>
          + Add a race
        </Link>
      </div>
      <FormError error={update.error ?? remove.error} />
      {/* No warnings must mean "checked and fine", so say when the check itself failed. */}
      {allYears.error && !season.error && (
        <p role="alert">
          Could not check your plan for races too close together.
          <ErrorCode error={allYears.error} />
        </p>
      )}
      {/* Always rendered: a live region announces only what changes inside it. */}
      <div role="status">
        {warnings.length > 0 && (
          <section className="card season-warnings" aria-labelledby="season-warnings">
            <h2 id="season-warnings">Check your plan</h2>
            <ul>
              {warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </section>
        )}
      </div>
      {content()}
    </>
  );
}
