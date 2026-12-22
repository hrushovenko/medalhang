import { Body, Controller, Get, HttpCode, Post, Req, Res, UseGuards } from "@nestjs/common";
import { SkipThrottle } from "@nestjs/throttler";
import type { Request, Response } from "express";
import {
  type LoginInput,
  loginSchema,
  type PublicUser,
  type RegisterInput,
  registerSchema,
} from "@medalhang/shared";
import { ZodValidationPipe } from "../../common/zod-validation.pipe.js";
import { AuthThrottleGuard } from "./auth-throttle.js";
import { AuthGuard, CurrentUser } from "./auth.guard.js";
import { AuthService, SESSION_COOKIE } from "./auth.service.js";

const secure = process.env.NODE_ENV === "production";

function setSessionCookie(res: Response, session: { id: string; expiresAt: Date }) {
  res.cookie(SESSION_COOKIE, session.id, {
    httpOnly: true, // not readable from JS: protects against XSS token theft
    sameSite: "lax", // basic CSRF protection
    secure,
    path: "/",
    expires: session.expiresAt,
  });
}

// HTTP only: validate, call the service, set cookies and status codes.
// `passthrough: true` lets us set a cookie on the Express response and still return
// the body normally, so Nest keeps serializing it and running filters.
@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post("register") // POST answers 201 by default in Nest
  @UseGuards(AuthThrottleGuard)
  @SkipThrottle({ account: true }) // no password to guess here, the per-IP limit is enough
  async register(
    @Body(new ZodValidationPipe(registerSchema)) input: RegisterInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PublicUser> {
    const { user, session } = await this.auth.register(input);
    setSessionCookie(res, session);
    return user;
  }

  @Post("login")
  @HttpCode(200)
  @UseGuards(AuthThrottleGuard)
  async login(
    @Body(new ZodValidationPipe(loginSchema)) input: LoginInput,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PublicUser> {
    const { user, session } = await this.auth.login(input);
    setSessionCookie(res, session);
    return user;
  }

  @Post("logout")
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    const sessionId: unknown = req.cookies[SESSION_COOKIE];
    if (typeof sessionId === "string") await this.auth.logout(sessionId);
    res.clearCookie(SESSION_COOKIE, { path: "/" });
  }

  @Get("me")
  @UseGuards(AuthGuard)
  me(@CurrentUser() user: PublicUser): PublicUser {
    return user;
  }
}
