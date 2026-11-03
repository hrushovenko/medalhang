import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useMe } from "../auth";
import { fieldError, FormError } from "../components/FieldError";

type DistanceRow = { label: string; km: string };

export function NewRacePage() {
  const { data: me, isPending } = useMe();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [distances, setDistances] = useState<DistanceRow[]>([{ label: "10K", km: "10" }]);

  const create = useMutation({
    mutationFn: api.createRace,
    onSuccess: (race) => {
      qc.invalidateQueries({ queryKey: ["races"] });
      navigate(`/races/${race.slug}`);
    },
  });

  if (isPending) return <p>Loading…</p>;
  if (me?.role !== "admin") return <Navigate to="/login" replace />;

  function updateRow(index: number, patch: Partial<DistanceRow>) {
    setDistances((rows) => rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const website = String(form.get("website") ?? "").trim();
    create.mutate({
      name: String(form.get("name")),
      city: String(form.get("city")),
      country: "UA",
      startDate: String(form.get("startDate")),
      website: website || undefined,
      distances: distances.map((d) => ({
        label: d.label,
        distanceM: Math.round(Number(d.km) * 1000),
      })),
    });
  }

  return (
    <>
      <h1>Add a race</h1>
      <form className="card form" onSubmit={onSubmit}>
        <label>
          Name
          <input name="name" required />
        </label>
        <label>
          City
          <input name="city" required />
        </label>
        <label>
          Date
          <input name="startDate" type="date" required />
        </label>
        <label>
          Website
          <input name="website" type="url" placeholder="https://" />
          {fieldError(create.error, "website") && (
            <small className="form-error">{fieldError(create.error, "website")}</small>
          )}
        </label>

        <fieldset>
          <legend>Distances</legend>
          {distances.map((row, i) => (
            <div key={i} className="distance-row">
              <label>
                Label
                <input
                  value={row.label}
                  onChange={(e) => updateRow(i, { label: e.target.value })}
                  required
                />
              </label>
              <label>
                Km
                <input
                  type="number"
                  step="0.001"
                  min="0.1"
                  value={row.km}
                  onChange={(e) => updateRow(i, { km: e.target.value })}
                  required
                />
              </label>
              {distances.length > 1 && (
                <button
                  type="button"
                  className="btn btn--ghost"
                  aria-label={`Remove distance ${row.label}`}
                  onClick={() => setDistances((rows) => rows.filter((_, j) => j !== i))}
                >
                  Remove
                </button>
              )}
            </div>
          ))}
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => setDistances((rows) => [...rows, { label: "", km: "" }])}
          >
            + Add distance
          </button>
        </fieldset>

        <FormError error={create.error} />
        <button type="submit" className="btn" disabled={create.isPending}>
          {create.isPending ? "Saving…" : "Save race"}
        </button>
      </form>
    </>
  );
}
