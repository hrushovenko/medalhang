import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { SeasonController } from "./season.controller.js";
import { SeasonService } from "./season.service.js";

// Imports AuthModule for AuthGuard (it needs AuthService).
@Module({
  imports: [AuthModule],
  controllers: [SeasonController],
  providers: [SeasonService],
})
export class SeasonModule {}
