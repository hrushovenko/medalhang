import { type FormEvent, useState } from "react";
import type { PublicUser, Race, UpdateRaceInput } from "@medalhang/shared";
import { fieldError, FormError } from "./FieldError";
import { formText } from "../form";

// Whoever added a race may edit it; admins may edit any race (the API checks the same).
export function canEditRace(me: PublicUser | null | undefined, race: Race): boolean {
  return Boolean(me && (me.role === "admin" || me.id === race.createdBy));
}

// id is set for a distance that already exists: the API then updates it in place, so
// runners' season entries stay attached to it. A row without an id is a new distance.
type DistanceRow = { key: number; id?: string; label: string; km: string };

let nextKey = 0;
function row(d: Partial<DistanceRow> = {}): DistanceRow {
  return { key: nextKey++, label: "", km: "", ...d };
}

// The same form for "Add a race" and "Edit race". Create and update take the same fields
// (UpdateRaceInput only adds the distance ids), so one onSubmit type serves both.
export function RaceForm({
  initial,
  submitLabel,
  pending,
  error,
  onSubmit,
}: {
  initial?: Race;
  submitLabel: string;
  pending: boolean;
  error: unknown;
  onSubmit: (input: UpdateRaceInput) => void;
}) {
  const [distances, setDistances] = useState<DistanceRow[]>(() =>
    initial
      ? initial.distances.map((d) =>
          row({ id: d.id, label: d.label, km: String(d.distanceM / 1000) }),
        )
      : [row({ label: "10K", km: "10" })],
  );

  function updateRow(key: number, patch: Partial<DistanceRow>) {
    setDistances((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const text = (name: string) => formText(form, name).trim();
    onSubmit({
      name: text("name"),
      city: text("city"),
      country: initial?.country ?? "UA",
      startDate: text("startDate"),
      website: text("website") || undefined,
      description: text("description") || undefined,
      distances: distances.map((d) => ({
        ...(d.id ? { id: d.id } : {}),
        label: d.label.trim(),
        distanceM: Math.round(Number(d.km) * 1000),
      })),
    });
  }

  return (
    <form className="card form" onSubmit={submit}>
      <label>
        Name
        <input name="name" required defaultValue={initial?.name} />
      </label>
      <label>
        City
        <input name="city" required defaultValue={initial?.city} />
      </label>
      <label>
        Date
        <input name="startDate" type="date" required defaultValue={initial?.startDate} />
      </label>
      <label>
        Website
        <input
          name="website"
          type="url"
          placeholder="https://"
          defaultValue={initial?.website ?? ""}
        />
        {fieldError(error, "website") && (
          <small className="form-error">{fieldError(error, "website")}</small>
        )}
      </label>
      <label>
        Description
        <textarea
          name="description"
          rows={3}
          maxLength={2000}
          defaultValue={initial?.description ?? ""}
        />
      </label>

      <fieldset>
        <legend>Distances</legend>
        {distances.map((d) => (
          <div key={d.key} className="distance-row">
            <label>
              Label
              <input
                value={d.label}
                onChange={(e) => updateRow(d.key, { label: e.target.value })}
                required
              />
            </label>
            <label>
              Km
              <input
                type="number"
                step="0.001"
                min="0.1"
                value={d.km}
                onChange={(e) => updateRow(d.key, { km: e.target.value })}
                required
              />
            </label>
            {distances.length > 1 && (
              <button
                type="button"
                className="btn btn--ghost"
                aria-label={`Remove distance ${d.label}`}
                onClick={() => setDistances((rows) => rows.filter((r) => r.key !== d.key))}
              >
                Remove
              </button>
            )}
          </div>
        ))}
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => setDistances((rows) => [...rows, row()])}
        >
          + Add distance
        </button>
        {fieldError(error, "distances") && (
          <small className="form-error">{fieldError(error, "distances")}</small>
        )}
      </fieldset>

      <FormError error={error} />
      <button type="submit" className="btn" disabled={pending}>
        {pending ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
