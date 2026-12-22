import { type ExecutionContext, Injectable } from "@nestjs/common";
import { ThrottlerGuard, type ThrottlerModuleOptions } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { HttpError } from "../../lib/http.js";

const WINDOW_MS = 15 * 60 * 1000;

// Two limits, counted per route:
// - "ip": all requests from one address. Stops trying many accounts, and mass sign-ups.
//   High enough for many people behind one address (an office, a mobile carrier).
// - "account": one address against one email. Stops guessing one person's password.
//   Keyed by email AND address: by email alone, anyone could lock the owner out.
// Counters are in this process's memory: they reset on restart and aren't shared between
// instances. Running more than one API instance needs a shared ThrottlerStorage.
export const AUTH_THROTTLE = {
  throttlers: [
    { name: "ip", ttl: WINDOW_MS, limit: 100 },
    { name: "account", ttl: WINDOW_MS, limit: 10 },
  ],
  // The default headers get a suffix per limit (Retry-After-ip), which clients don't know.
  // AuthThrottleGuard sets the standard Retry-After instead.
  setHeaders: false,
} satisfies ThrottlerModuleOptions;

// Guards run before pipes, so the body isn't validated yet: it can be anything. Normalize
// like loginSchema does, or " Me@x.com" would get a fresh set of attempts.
function emailOf(req: Request): string {
  const body: unknown = req.body;
  if (typeof body !== "object" || body === null || !("email" in body)) return "";
  return typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
}

@Injectable()
export class AuthThrottleGuard extends ThrottlerGuard {
  protected override async handleRequest(
    props: Parameters<ThrottlerGuard["handleRequest"]>[0],
  ): Promise<boolean> {
    if (props.throttler.name !== "account") return super.handleRequest(props);
    return super.handleRequest({
      ...props,
      getTracker: async (req, ctx) =>
        `${await props.getTracker(req, ctx)} ${emailOf(ctx.switchToHttp().getRequest<Request>())}`,
    });
  }

  protected override async throwThrottlingException(
    ctx: ExecutionContext,
    { timeToBlockExpire }: { timeToBlockExpire: number },
  ): Promise<void> {
    ctx.switchToHttp().getResponse<Response>().setHeader("Retry-After", timeToBlockExpire);
    throw new HttpError(429, "Too many attempts. Please try again later.");
  }
}
