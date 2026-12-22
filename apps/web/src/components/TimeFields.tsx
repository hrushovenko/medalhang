import { useState } from "react";
import { formatPace } from "../pace";

// Hours, minutes and seconds as separate fields: a single "1:45" would be ambiguous
// (1 h 45 min for a half marathon, 1 min 45 s for nothing anyone runs).

/** Total seconds from the form's hours/minutes/seconds fields; null when all are empty or 0. */
export function targetSeconds(form: FormData): number | null {
  const part = (name: string) => Number(form.get(name) || 0);
  const total = part("hours") * 3600 + part("minutes") * 60 + part("seconds");
  return total > 0 ? total : null;
}

function split(totalSec: number | null | undefined) {
  if (!totalSec) return { h: undefined, m: undefined, s: undefined };
  return {
    h: Math.floor(totalSec / 3600),
    m: Math.floor((totalSec % 3600) / 60),
    s: totalSec % 60,
  };
}

export function TimeFields({
  legend,
  distanceM,
  defaultSec,
  error,
}: {
  legend: string;
  distanceM: number;
  defaultSec?: number | null;
  error?: string;
}) {
  const d = split(defaultSec);
  // Only for the pace below. The inputs keep their own values and the form reads them on submit.
  const [sec, setSec] = useState(defaultSec ?? null);
  return (
    <fieldset
      onInput={(e) => {
        const { form } = e.currentTarget;
        if (form) setSec(targetSeconds(new FormData(form)));
      }}
    >
      <legend>{legend}</legend>
      <div className="time-row">
        <label>
          Hours
          <input
            name="hours"
            type="number"
            min="0"
            max="48"
            inputMode="numeric"
            defaultValue={d.h}
          />
        </label>
        <label>
          Minutes
          <input
            name="minutes"
            type="number"
            min="0"
            max="59"
            inputMode="numeric"
            defaultValue={d.m}
          />
        </label>
        <label>
          Seconds
          <input
            name="seconds"
            type="number"
            min="0"
            max="59"
            inputMode="numeric"
            defaultValue={d.s}
          />
        </label>
      </div>
      {/* <output> is a live region: screen readers announce the new pace. */}
      <output className="muted">{sec !== null && `Pace: ${formatPace(sec, distanceM)}`}</output>
      {error && <small className="form-error">{error}</small>}
    </fieldset>
  );
}
