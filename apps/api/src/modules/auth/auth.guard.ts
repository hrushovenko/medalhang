import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import type { PublicUser, Role } from "@medalhang/shared";
import { HttpError } from "../../lib/http.js";
import { AuthService, SESSION_COOKIE } from "./auth.service.js";

// Express merges this global interface into its Request type.
declare global {
  namespace Express {
    interface Request {
      // Set by AuthGuard; only routes behind it can rely on it.
      user?: PublicUser;
    }
  }
}

// Authentication: resolves the session cookie into req.user, or 401.
// Usage: @UseGuards(AuthGuard) on a route or a controller.
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<Request>();
    const sessionId: unknown = req.cookies[SESSION_COOKIE];
    const user = typeof sessionId === "string" ? await this.auth.userForSession(sessionId) : null;
    if (!user) throw new HttpError(401, "Not authenticated");
    req.user = user;
    return true;
  }
}

// Route metadata: the role a route requires. Read by RolesGuard.
// Later: replace with capabilities (e.g. "race:create") if roles like "coach" appear.
export const Roles = Reflector.createDecorator<Role>();

// Authorization: 403 unless the user has the role from @Roles(). Runs after AuthGuard,
// so list it second: @UseGuards(AuthGuard, RolesGuard) @Roles("admin").
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const role = this.reflector.getAllAndOverride(Roles, [ctx.getHandler(), ctx.getClass()]);
    if (!role) return true;
    const { user } = ctx.switchToHttp().getRequest<Request>();
    if (!user) throw new HttpError(401, "Not authenticated");
    if (user.role !== role) throw new HttpError(403, "Forbidden");
    return true;
  }
}

// The authenticated user as a handler parameter: me(@CurrentUser() user: PublicUser).
// Valid only behind AuthGuard; without it this is a 401, never a silent undefined.
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext) => {
  const { user } = ctx.switchToHttp().getRequest<Request>();
  if (!user) throw new HttpError(401, "Not authenticated");
  return user;
});
