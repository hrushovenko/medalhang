// Contracts shared between API and web.
// The API validates input with these schemas; the web uses the inferred types.
import { z } from "zod";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD");

// ---------- Auth ----------

export const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8, "At least 8 characters").max(128),
  displayName: z.string().trim().min(1).max(60),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const roleSchema = z.enum(["user", "admin"]);
export type Role = z.infer<typeof roleSchema>;

export type PublicUser = {
  id: string;
  email: string;
  displayName: string;
  role: Role;
};

// ---------- Races ----------

export const raceDistanceInputSchema = z.object({
  label: z.string().trim().min(1).max(60), // "Half marathon", "10K"
  distanceM: z.number().int().positive().max(500_000), // meters
});

export const createRaceSchema = z.object({
  name: z.string().trim().min(2).max(120),
  city: z.string().trim().min(1).max(80),
  country: z.string().trim().length(2).toUpperCase().default("UA"),
  startDate: isoDate,
  website: z.string().url().optional(),
  description: z.string().max(2000).optional(),
  distances: z.array(raceDistanceInputSchema).min(1).max(10),
});
export type CreateRaceInput = z.infer<typeof createRaceSchema>;

export const raceQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  city: z.string().trim().max(80).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  minKm: z.coerce.number().nonnegative().optional(),
  maxKm: z.coerce.number().positive().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type RaceQuery = z.infer<typeof raceQuerySchema>;

export type RaceDistance = {
  id: string;
  label: string;
  distanceM: number;
};

export type Race = {
  id: string;
  slug: string;
  name: string;
  city: string;
  country: string;
  startDate: string;
  website: string | null;
  description: string | null;
  distances: RaceDistance[];
};

export type Paginated<T> = {
  items: T[];
  total: number;
  page: number;
  limit: number;
};

export type ApiError = {
  error: string;
  details?: unknown;
  // Set on 500s: the id to look up in the server logs (also in the x-request-id header).
  requestId?: string;
};
