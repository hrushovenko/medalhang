import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { RacesController } from "./races.controller.js";
import { RaceService } from "./races.service.js";

// Imports AuthModule for its guards (AuthGuard needs AuthService).
@Module({
  imports: [AuthModule],
  controllers: [RacesController],
  providers: [RaceService],
})
export class RacesModule {}
