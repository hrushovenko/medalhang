import { Module } from "@nestjs/common";
import { ThrottlerModule } from "@nestjs/throttler";
import { AUTH_THROTTLE } from "./auth-throttle.js";
import { AuthController } from "./auth.controller.js";
import { AuthGuard, RolesGuard } from "./auth.guard.js";
import { AuthService } from "./auth.service.js";

// Exports the guards and the service they depend on, so any module that imports AuthModule
// can protect its routes with @UseGuards(AuthGuard, RolesGuard).
@Module({
  imports: [ThrottlerModule.forRoot(AUTH_THROTTLE)],
  controllers: [AuthController],
  providers: [AuthService, AuthGuard, RolesGuard],
  exports: [AuthService, AuthGuard, RolesGuard],
})
export class AuthModule {}
