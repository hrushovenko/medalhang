import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { z } from "zod";

export const REQUEST_ID_HEADER = "x-request-id";

// An incoming id (from a proxy, load balancer or another service) is untrusted input
// that ends up in every log line: accept only short, log-safe values.
const incomingIdSchema = z.string().regex(/^[A-Za-z0-9._-]{1,128}$/);

export function genReqId(req: IncomingMessage): string {
  const incoming = incomingIdSchema.safeParse(req.headers[REQUEST_ID_HEADER]);
  return incoming.success ? incoming.data : randomUUID();
}

// Express-level middleware, registered first in configureApp(): it runs for every request,
// unknown routes included, before Nest routing. Sets `req.id` (pino-http reuses it for the
// log lines) and echoes it in the response header.
export function requestId(req: IncomingMessage, res: ServerResponse, next: () => void) {
  req.id = genReqId(req);
  res.setHeader(REQUEST_ID_HEADER, req.id);
  next();
}
