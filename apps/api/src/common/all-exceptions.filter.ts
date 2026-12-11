import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { HttpError } from "../lib/http.js";

// Status of errors thrown outside Nest's HttpException, e.g. by Express's body parser
// on malformed JSON ({ status: 400, type: "entity.parse.failed" }).
function statusOf(err: unknown): number | undefined {
  if (typeof err !== "object" || err === null) return undefined;
  const { status, statusCode } = err as { status?: unknown; statusCode?: unknown };
  const value = typeof status === "number" ? status : statusCode;
  return typeof value === "number" ? value : undefined;
}

// One place that turns every error into the API's response shape:
// expected errors → { error, details }, anything unexpected → a generic 500 with the
// request id, so internals never leak but the failure is easy to find in the logs.
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly fallbackLog = new Logger(AllExceptionsFilter.name);

  catch(err: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();

    if (err instanceof HttpError) {
      res.status(err.statusCode).json({ error: err.message, details: err.details });
      return;
    }

    // Nest's own 4xx (unknown route, ...) and Express's (malformed JSON, payload too large).
    const status = err instanceof HttpException ? err.getStatus() : statusOf(err);
    if (status !== undefined && status >= 400 && status < 500) {
      const message = err instanceof Error ? err.message : "Bad request";
      res.status(status).json({ error: message });
      return;
    }

    // req.log comes from nestjs-pino; an error raised before its middleware ran has none.
    if (req.log) req.log.error({ err }, "unhandled error");
    else this.fallbackLog.error(err);
    res.status(500).json({ error: "Internal server error", requestId: req.id });
  }
}
