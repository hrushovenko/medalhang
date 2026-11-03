import type { ZodType, ZodTypeDef } from "zod";

export class HttpError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

// Validate untrusted input (body, query, params). Throws 400 with field errors.
export function parse<T>(schema: ZodType<T, ZodTypeDef, unknown>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new HttpError(400, "Validation failed", result.error.flatten().fieldErrors);
  }
  return result.data;
}
