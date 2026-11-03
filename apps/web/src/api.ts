import type {
  ApiError,
  CreateRaceInput,
  LoginInput,
  Paginated,
  PublicUser,
  Race,
  RegisterInput,
} from "@medalhang/shared";

export class ApiRequestError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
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

  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const err = body as ApiError | null;
    throw new ApiRequestError(res.status, err?.error ?? res.statusText, err?.details);
  }
  return body as T;
}

const post = <T>(path: string, data?: unknown) =>
  request<T>(path, { method: "POST", body: data ? JSON.stringify(data) : undefined });

export const api = {
  me: () => request<PublicUser>("/api/auth/me"),
  login: (input: LoginInput) => post<PublicUser>("/api/auth/login", input),
  register: (input: RegisterInput) => post<PublicUser>("/api/auth/register", input),
  logout: () => post<void>("/api/auth/logout"),

  races: (params: URLSearchParams) => request<Paginated<Race>>(`/api/races?${params}`),
  race: (slug: string) => request<Race>(`/api/races/${encodeURIComponent(slug)}`),
  createRace: (input: CreateRaceInput) => post<Race>("/api/races", input),
};
