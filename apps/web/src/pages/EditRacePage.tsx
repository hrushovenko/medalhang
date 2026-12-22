import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UpdateRaceInput } from "@medalhang/shared";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { api, ApiRequestError } from "../api";
import { MY_KEY, useMe } from "../auth";
import { ErrorCode } from "../components/FieldError";
import { canEditRace, RaceForm } from "../components/RaceForm";

export function EditRacePage() {
  const { slug = "" } = useParams();
  const { data: me, isPending: mePending } = useMe();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const {
    data: race,
    error,
    isPending,
  } = useQuery({
    queryKey: ["race", slug],
    queryFn: () => api.race(slug),
  });

  const save = useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateRaceInput }) =>
      api.updateRace(id, input),
    onSuccess: (updated) => {
      qc.setQueryData(["race", updated.slug], updated);
      // The list and runners' seasons show the race's name, date and distances too.
      void qc.invalidateQueries({ queryKey: ["races"] });
      void qc.invalidateQueries({ queryKey: MY_KEY });
      void navigate(`/races/${updated.slug}`);
    },
  });

  if (mePending || isPending) return <p>Loading…</p>;
  if (!me) return <Navigate to="/login" replace />;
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
  if (!canEditRace(me, race)) {
    return (
      <>
        <h1>Edit race</h1>
        <p role="alert">Only the person who added this race can edit it.</p>
        <Link to={`/races/${race.slug}`}>Back to the race</Link>
      </>
    );
  }

  return (
    <>
      <Link to={`/races/${race.slug}`}>← Back to the race</Link>
      <h1>Edit {race.name}</h1>
      <p className="muted">
        A distance that runners have in their season can be renamed or changed, but not removed.
      </p>
      <RaceForm
        initial={race}
        submitLabel="Save changes"
        pending={save.isPending}
        error={save.error}
        onSubmit={(input) => save.mutate({ id: race.id, input })}
      />
    </>
  );
}
