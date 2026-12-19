import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { api, ApiRequestError } from "../api";
import { useMe } from "../auth";
import { AddToSeason } from "../components/AddToSeason";
import { ErrorCode } from "../components/FieldError";
import { canEditRace } from "../components/RaceForm";
import { formatDate, formatKm } from "../format";

export function RaceDetailPage() {
  const { slug = "" } = useParams();
  const { data: me } = useMe();
  const {
    data: race,
    error,
    isPending,
  } = useQuery({
    queryKey: ["race", slug],
    queryFn: () => api.race(slug),
  });

  if (isPending) return <p>Loading…</p>;
  if (error instanceof ApiRequestError && error.status === 404) {
    return (
      <>
        <h1>Race not found</h1>
        <Link to="/">Back to races</Link>
      </>
    );
  }
  if (!race) {
    return (
      <p role="alert">
        Could not load the race.
        <ErrorCode error={error} />
      </p>
    );
  }

  return (
    <article>
      <Link to="/">← All races</Link>
      <div className="race-title">
        <h1>{race.name}</h1>
        {canEditRace(me, race) && (
          <Link className="btn btn--ghost" to={`/races/${race.slug}/edit`}>
            Edit race
          </Link>
        )}
      </div>
      <p className="muted">
        <time dateTime={race.startDate}>{formatDate(race.startDate)}</time> · {race.city},{" "}
        {race.country}
      </p>
      {race.description && <p>{race.description}</p>}

      <h2>Distances</h2>
      <ul className="chips">
        {race.distances.map((d) => (
          <li key={d.id} className="chip">
            {d.label} <span className="muted">({formatKm(d.distanceM)})</span>
          </li>
        ))}
      </ul>

      {race.website && (
        <p>
          <a href={race.website} target="_blank" rel="noreferrer">
            Official website
          </a>
        </p>
      )}

      <AddToSeason race={race} />
    </article>
  );
}
