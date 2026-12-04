import { randomUUID } from "node:crypto";
import type { IncomingMessage } from "node:http";
import { z } from "zod";

export const REQUEST_ID_HEADER = "x-request-id";

// An incoming id (from a proxy, load balancer or another service) is untrusted input
// that ends up in every log line: accept only short, log-safe values.
const incomingIdSchema = z.string().regex(/^[A-Za-z0-9._-]{1,128}$/);

// Fastify calls this once per request; the result becomes `req.id` and the `reqId`
// field on every log line written through `req.log`.
export function genReqId(req: IncomingMessage): string {
  const incoming = incomingIdSchema.safeParse(req.headers[REQUEST_ID_HEADER]);
  return incoming.success ? incoming.data : randomUUID();
}
