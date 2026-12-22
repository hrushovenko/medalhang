import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Navigate, useNavigate } from "react-router-dom";
import { api } from "../api";
import { useMe } from "../auth";
import { RaceForm } from "../components/RaceForm";

// Until races are imported from other sites, any logged-in runner adds the races they need.
export function NewRacePage() {
  const { data: me, isPending } = useMe();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const create = useMutation({
    mutationFn: api.createRace,
    onSuccess: (race) => {
      void qc.invalidateQueries({ queryKey: ["races"] });
      void navigate(`/races/${race.slug}`);
    },
  });

  if (isPending) return <p>Loading…</p>;
  if (!me) return <Navigate to="/login" replace />;

  return (
    <>
      <h1>Add a race</h1>
      <RaceForm
        submitLabel="Save race"
        pending={create.isPending}
        error={create.error}
        // A new race has no distance ids yet: the create input is the same minus ids.
        onSubmit={(input) =>
          create.mutate({
            ...input,
            distances: input.distances.map(({ label, distanceM }) => ({ label, distanceM })),
          })
        }
      />
    </>
  );
}
