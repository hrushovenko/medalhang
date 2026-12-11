import { Body, Controller, Get, Param, Post, Query, UseGuards } from "@nestjs/common";
import { z } from "zod";
import {
  type CreateRaceInput,
  createRaceSchema,
  type Paginated,
  type PublicUser,
  type Race,
  type RaceQuery,
  raceQuerySchema,
} from "@medalhang/shared";
import { ZodValidationPipe } from "../../common/zod-validation.pipe.js";
import { AuthGuard, CurrentUser, Roles, RolesGuard } from "../auth/auth.guard.js";
import { RaceService } from "./races.service.js";

const slugParams = z.object({ slug: z.string().min(1) });

@Controller("races")
export class RacesController {
  constructor(private readonly races: RaceService) {}

  @Get()
  list(@Query(new ZodValidationPipe(raceQuerySchema)) query: RaceQuery): Promise<Paginated<Race>> {
    return this.races.list(query);
  }

  @Get(":slug")
  getBySlug(@Param(new ZodValidationPipe(slugParams)) { slug }: { slug: string }): Promise<Race> {
    return this.races.getBySlug(slug);
  }

  // For now only admins add races. Later: scrapers + "suggest a race" for users.
  // Guards run before pipes: a guest gets 401 and a user 403 before the body is validated.
  @Post()
  @UseGuards(AuthGuard, RolesGuard)
  @Roles("admin")
  create(
    @Body(new ZodValidationPipe(createRaceSchema)) input: CreateRaceInput,
    @CurrentUser() user: PublicUser,
  ): Promise<Race> {
    return this.races.create(input, user.id);
  }
}
