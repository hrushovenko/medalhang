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
    const { fieldErrors, formErrors } = result.error.flatten();
    // Errors not tied to one field (from .refine on the whole object) go under `_form`,
    // so the client still gets a reason instead of an empty details object.
    const details = formErrors.length ? { ...fieldErrors, _form: formErrors } : fieldErrors;
    throw new HttpError(400, "Validation failed", details);
  }
  return result.data;
}
