import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { LoginInput, PublicUser, RegisterInput } from "@medalhang/shared";
import { api, ApiRequestError } from "./api";

const ME_KEY = ["me"] as const;

// Every query that holds the logged-in user's own data (season, later medals and results)
// lives under this prefix. When the user changes, it is dropped from the cache, so the
// next user never sees the previous one's data, not even for the moment a refetch takes.
export const MY_KEY = ["my"] as const;

function switchUser(qc: QueryClient, user: PublicUser | null) {
  qc.removeQueries({ queryKey: MY_KEY });
  qc.setQueryData(ME_KEY, user);
}

export function useMe() {
  return useQuery({
    queryKey: ME_KEY,
    queryFn: async () => {
      try {
        return await api.me();
      } catch (e) {
        if (e instanceof ApiRequestError && e.status === 401) return null; // guest
        throw e;
      }
    },
    staleTime: 5 * 60_000,
  });
}

export function useLogin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: LoginInput) => api.login(input),
    onSuccess: (user) => switchUser(qc, user),
  });
}

export function useRegister() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: RegisterInput) => api.register(input),
    onSuccess: (user) => switchUser(qc, user),
  });
}

export function useLogout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: api.logout,
    onSuccess: () => switchUser(qc, null),
  });
}
