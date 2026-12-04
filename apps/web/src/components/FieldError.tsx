import { ApiRequestError } from "../api";

// Renders the field-level message from a 400 response, if there is one.
export function fieldError(error: unknown, field: string): string | undefined {
  if (!(error instanceof ApiRequestError) || !error.details) return undefined;
  const messages = (error.details as Record<string, string[] | undefined>)[field];
  return messages?.[0];
}

function isServerError(error: unknown): error is ApiRequestError {
  return error instanceof ApiRequestError && error.status >= 500;
}

// For server errors only: 4xx are the user's to fix and need no reference code.
export function ErrorCode({ error }: { error: unknown }) {
  if (!isServerError(error) || !error.requestId) return null;
  return (
    <>
      {" "}
      Error code: <code>{error.requestId}</code>
    </>
  );
}

export function FormError({ error }: { error: unknown }) {
  if (!error) return null;
  const message = isServerError(error)
    ? "Something went wrong on our side."
    : error instanceof Error
      ? error.message
      : "Something went wrong";
  return (
    <p role="alert" className="form-error">
      {message}
      <ErrorCode error={error} />
    </p>
  );
}
