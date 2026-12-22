import type {
  ApiError,
  CreateRaceInput,
  CreateSeasonEntryRequest,
  LoginInput,
  Paginated,
  PublicUser,
  Race,
  RegisterInput,
  SeasonEntry,
  UpdateRaceInput,
  UpdateSeasonEntryInput,
} from "@medalhang/shared";

export class ApiRequestError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
    // Server-side id of the failed request: lets support find it in the API logs.
    public requestId?: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: "include",
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    ...init,
  });
  if (res.status === 204) return undefined as T;

  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const err = body as ApiError | null;
    // The body carries it on 500s; the header covers responses without a JSON body
    // (e.g. a proxy error page).
    const requestId = err?.requestId ?? res.headers.get("x-request-id") ?? undefined;
    throw new ApiRequestError(res.status, err?.error ?? res.statusText, err?.details, requestId);
  }
  return body as T;
}

const post = <T>(path: string, data?: unknown) =>
  request<T>(path, { method: "POST", body: data ? JSON.stringify(data) : undefined });

const put = <T>(path: string, data: unknown) =>
  request<T>(path, { method: "PUT", body: JSON.stringify(data) });

const patch = <T>(path: string, data: unknown) =>
  request<T>(path, { method: "PATCH", body: JSON.stringify(data) });

export const api = {
  me: () => request<PublicUser>("/api/auth/me"),
  login: (input: LoginInput) => post<PublicUser>("/api/auth/login", input),
  register: (input: RegisterInput) => post<PublicUser>("/api/auth/register", input),
  logout: () => post<void>("/api/auth/logout"),

  races: (params: URLSearchParams) => request<Paginated<Race>>(`/api/races?${params}`),
  race: (slug: string) => request<Race>(`/api/races/${encodeURIComponent(slug)}`),
  createRace: (input: CreateRaceInput) => post<Race>("/api/races", input),
  updateRace: (id: string, input: UpdateRaceInput) =>
    put<Race>(`/api/races/${encodeURIComponent(id)}`, input),

  season: (year?: number) =>
    request<SeasonEntry[]>(year === undefined ? "/api/me/season" : `/api/me/season?year=${year}`),
  addSeasonEntry: (input: CreateSeasonEntryRequest) => post<SeasonEntry>("/api/me/season", input),
  updateSeasonEntry: (id: string, input: UpdateSeasonEntryInput) =>
    patch<SeasonEntry>(`/api/me/season/${encodeURIComponent(id)}`, input),
  deleteSeasonEntry: (id: string) =>
    request<void>(`/api/me/season/${encodeURIComponent(id)}`, { method: "DELETE" }),
};
