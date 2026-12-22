import { type FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { prioritySchema, type Race } from "@medalhang/shared";
import { useMe } from "../auth";
import { formatDuration, formatKm } from "../format";
import { useAddToSeason, useSeason } from "../season";
import { PRIORITY_LABELS, STATUS_LABELS } from "../season-labels";
import { ErrorCode, fieldError, FormError } from "./FieldError";
import { targetSeconds, TimeFields } from "./TimeFields";
import { formText } from "../form";

// "Add to my season" on the race page. A runner enters a race at one distance only (the API
// enforces it with a 409). Every distance stays in the list: the chosen one is framed and
// marked, the others are locked with a note on how to switch.
export function AddToSeason({ race }: { race: Race }) {
  const { data: me, isPending: mePending, error: meError } = useMe();
  const season = useSeason(undefined, Boolean(me));
  const add = useAddToSeason();
  // The chosen distance: drives both the radios and the pace, so they can't disagree.
  // Until a choice is made the first one is preselected.
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = race.distances.find((d) => d.id === pickedId) ?? race.distances[0];

  // undefined (still loading) is not the same as null (guest): don't flash "Log in".
  if (mePending) return <p>Loading your season…</p>;
  // A failed /me is not "logged out": don't ask a logged-in user to log in.
  if (meError) {
    return (
      <p role="alert">
        Could not check your login. Try again later.
        <ErrorCode error={meError} />
      </p>
    );
  }
  if (!me) {
    return (
      <p>
        <Link to="/login">Log in</Link> to add this race to your season.
      </p>
    );
  }
  if (season.isPending) return <p>Loading your season…</p>;
  if (season.error) {
    return (
      <p role="alert">
        Could not load your season.
        <ErrorCode error={season.error} />
      </p>
    );
  }

  const entry = season.data.find((e) => e.race.id === race.id);
  const year = race.startDate.slice(0, 4);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    add.mutate(
      {
        raceDistanceId: formText(form, "raceDistanceId"),
        // Form values are plain strings: validate instead of casting.
        priority: prioritySchema.parse(form.get("priority")),
        targetTimeSec: targetSeconds(form) ?? undefined,
      },
      { onSuccess: () => formEl.reset() },
    );
  }

  return (
    <section aria-labelledby="add-to-season" className="card season-add">
      <h2 id="add-to-season">My season</h2>

      {/* key: re-mount when the entry appears or goes, so the time fields start fresh. */}
      <form key={entry?.id ?? "none"} className="form" onSubmit={onSubmit}>
        <fieldset>
          <legend>Distance</legend>
          <ul className="distance-options">
            {race.distances.map((d) => {
              const chosen = entry?.distance.id === d.id;
              const variant = chosen
                ? " distance-option--planned"
                : entry
                  ? " distance-option--locked"
                  : "";
              return (
                <li key={d.id}>
                  <label className={`distance-option${variant}`}>
                    <input
                      type="radio"
                      name="raceDistanceId"
                      value={d.id}
                      disabled={Boolean(entry)}
                      checked={entry ? chosen : d.id === picked?.id}
                      onChange={() => setPickedId(d.id)}
                      required
                    />
                    <span className="distance-option__name">
                      {d.label} <span className="muted">({formatKm(d.distanceM)})</span>
                    </span>
                    {chosen && entry && (
                      <span className="distance-option__planned">
                        <span className="planned-badge">✓ In your season</span>{" "}
                        {PRIORITY_LABELS[entry.priority]} · {STATUS_LABELS[entry.status]}
                        {entry.targetTimeSec !== null &&
                          ` · target ${formatDuration(entry.targetTimeSec)}`}
                      </span>
                    )}
                  </label>
                </li>
              );
            })}
          </ul>
        </fieldset>

        {!entry ? (
          <>
            <label>
              Priority
              <select name="priority" defaultValue="B">
                {prioritySchema.options.map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABELS[p]}
                  </option>
                ))}
              </select>
            </label>
            {picked && (
              <TimeFields
                legend="Target time (optional)"
                distanceM={picked.distanceM}
                error={fieldError(add.error, "targetTimeSec")}
              />
            )}
            <FormError error={add.error} />
            <button type="submit" className="btn" disabled={add.isPending}>
              {add.isPending ? "Adding…" : "Add to season"}
            </button>
          </>
        ) : (
          <p className="muted">
            You're running {entry.distance.label} in this race. One distance per race: to switch,
            remove it from your season first.
          </p>
        )}
      </form>

      {entry && (
        <p>
          <Link to={`/season?year=${year}`}>Open my {year} season</Link>
        </p>
      )}
    </section>
  );
}
