import { useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateSeasonEntryRequest, UpdateSeasonEntryInput } from "@medalhang/shared";
import { api } from "./api";
import { MY_KEY } from "./auth";

// One cache entry per year, plus "all" (used on the race page). Every change, successful
// or not, invalidates the whole season prefix, so each view refetches what it shows: a 409
// or 404 usually means the cached list is out of date (e.g. changed in another tab). It sits under MY_KEY,
// so logging in or out drops it (see auth.tsx).
const SEASON_KEY = [...MY_KEY, "season"] as const;
const UPDATE_KEY = ["updateSeasonEntry"] as const;

type UpdateVars = { id: string; input: UpdateSeasonEntryInput };

export function useSeason(year?: number, enabled = true) {
  return useQuery({
    queryKey: [...SEASON_KEY, year ?? "all"],
    queryFn: () => api.season(year),
    enabled,
  });
}

export function useAddToSeason() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateSeasonEntryRequest) => api.addSeasonEntry(input),
    onSettled: () => qc.invalidateQueries({ queryKey: SEASON_KEY }),
  });
}

export function useUpdateSeasonEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: UPDATE_KEY,
    mutationFn: ({ id, input }: UpdateVars) => api.updateSeasonEntry(id, input),
    // Returning the promise keeps the mutation pending until the refetch lands, so the
    // optimistic value below is shown until the real one replaces it.
    onSettled: () => qc.invalidateQueries({ queryKey: SEASON_KEY }),
  });
}

// Changes still in flight, merged per entry (later ones win). It reads every pending
// update, not just the latest call: two quick edits on two entries both stay visible.
export function usePendingSeasonUpdates(): Map<string, UpdateSeasonEntryInput> {
  const pending = useMutationState({
    filters: { mutationKey: UPDATE_KEY, status: "pending" },
    // The cache types variables as unknown; only useUpdateSeasonEntry uses this key.
    select: (m) => m.state.variables as UpdateVars | undefined,
  });
  const byId = new Map<string, UpdateSeasonEntryInput>();
  for (const v of pending) {
    if (v) byId.set(v.id, { ...byId.get(v.id), ...v.input });
  }
  return byId;
}

export function useDeleteSeasonEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteSeasonEntry(id),
    onSettled: () => qc.invalidateQueries({ queryKey: SEASON_KEY }),
  });
}
