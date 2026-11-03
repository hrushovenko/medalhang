import { ApiRequestError } from "../api";

// Renders the field-level message from a 400 response, if there is one.
export function fieldError(error: unknown, field: string): string | undefined {
  if (!(error instanceof ApiRequestError) || !error.details) return undefined;
  const messages = (error.details as Record<string, string[] | undefined>)[field];
  return messages?.[0];
}

export function FormError({ error }: { error: unknown }) {
  if (!error) return null;
  const message = error instanceof Error ? error.message : "Something went wrong";
  return (
    <p role="alert" className="form-error">
      {message}
    </p>
  );
}
