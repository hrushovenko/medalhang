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

// PUT /api/races/:id replaces the whole race: a field left out (website, description)
// is cleared. A distance with an id is updated in place, so season entries stay attached
// to it; one without an id is added; an existing one missing from the list is removed
// (refused with a 409 while it is in someone's season).
export const updateRaceSchema = createRaceSchema.extend({
  distances: z
    .array(raceDistanceInputSchema.extend({ id: z.string().uuid().optional() }))
    .min(1)
    .max(10)
    .refine((list) => {
      const ids = list.flatMap((d) => (d.id ? [d.id] : []));
      return new Set(ids).size === ids.length;
    }, "A distance is listed twice"),
});
export type UpdateRaceInput = z.infer<typeof updateRaceSchema>;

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
  // Who added it: they may edit it (and admins may edit any race). Null once that user is gone.
  createdBy: string | null;
  distances: RaceDistance[];
};

export type Paginated<T> = {
  items: T[];
  total: number;
  page: number;
  limit: number;
};

// ---------- Season ----------
// The enum values are defined once here; the DB enums in apps/api use the same lists.

export const prioritySchema = z.enum(["A", "B", "C"]);
export type Priority = z.infer<typeof prioritySchema>;

export const entryStatusSchema = z.enum(["planned", "registered", "done", "dns"]);
export type EntryStatus = z.infer<typeof entryStatusSchema>;

export const visibilitySchema = z.enum(["public", "friends", "private"]);
export type Visibility = z.infer<typeof visibilitySchema>;

// Seconds; 48 h covers multi-day ultras.
const targetTimeSec = z
  .number()
  .int()
  .positive()
  .max(48 * 60 * 60);

export const createSeasonEntrySchema = z.object({
  raceDistanceId: z.string().uuid(),
  priority: prioritySchema,
  targetTimeSec: targetTimeSec.optional(),
  status: entryStatusSchema.default("planned"),
  // Private by default: sharing is the user's choice.
  visibility: visibilitySchema.default("private"),
});
export type CreateSeasonEntryInput = z.infer<typeof createSeasonEntrySchema>;
// What a client sends: fields with a default (status, visibility) may be left out.
export type CreateSeasonEntryRequest = z.input<typeof createSeasonEntrySchema>;

// The distance can't be changed: delete the entry and add another one.
// targetTimeSec: null clears the target.
export const updateSeasonEntrySchema = z
  .object({
    priority: prioritySchema.optional(),
    targetTimeSec: targetTimeSec.nullable().optional(),
    status: entryStatusSchema.optional(),
    visibility: visibilitySchema.optional(),
  })
  .refine((o) => Object.values(o).some((v) => v !== undefined), "Nothing to update");
export type UpdateSeasonEntryInput = z.infer<typeof updateSeasonEntrySchema>;

export const seasonQuerySchema = z.object({
  // Calendar year of the race date; all entries when omitted.
  year: z.coerce.number().int().min(2000).max(2100).optional(),
});
export type SeasonQuery = z.infer<typeof seasonQuerySchema>;

export type SeasonEntry = {
  id: string;
  priority: Priority;
  targetTimeSec: number | null;
  status: EntryStatus;
  visibility: Visibility;
  race: Pick<Race, "id" | "slug" | "name" | "city" | "startDate">;
  distance: RaceDistance;
};

export type ApiError = {
  error: string;
  details?: unknown;
  // Set on 500s: the id to look up in the server logs (also in the x-request-id header).
  requestId?: string;
};
