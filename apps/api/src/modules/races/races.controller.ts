import { Body, Controller, Get, Param, Post, Put, Query, UseGuards } from "@nestjs/common";
import { z } from "zod";
import {
  type CreateRaceInput,
  createRaceSchema,
  type Paginated,
  type PublicUser,
  type Race,
  type RaceQuery,
  raceQuerySchema,
  type UpdateRaceInput,
  updateRaceSchema,
} from "@medalhang/shared";
import { ZodValidationPipe } from "../../common/zod-validation.pipe.js";
import { AuthGuard, CurrentUser } from "../auth/auth.guard.js";
import { RaceService } from "./races.service.js";

const slugParams = z.object({ slug: z.string().min(1) });
const idParams = z.object({ id: z.string().uuid() });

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

  // Until races are imported from other sites, runners add the ones they need by hand:
  // any logged-in user may add a race. Guards run before pipes: a guest gets 401 before
  // the body is validated.
  @Post()
  @UseGuards(AuthGuard)
  create(
    @Body(new ZodValidationPipe(createRaceSchema)) input: CreateRaceInput,
    @CurrentUser() user: PublicUser,
  ): Promise<Race> {
    return this.races.create(input, user.id);
  }

  // Whoever added the race may edit it; admins may edit any race (checked in the service).
  @Put(":id")
  @UseGuards(AuthGuard)
  update(
    @Param(new ZodValidationPipe(idParams)) { id }: { id: string },
    @Body(new ZodValidationPipe(updateRaceSchema)) input: UpdateRaceInput,
    @CurrentUser() user: PublicUser,
  ): Promise<Race> {
    return this.races.update(id, input, user);
  }
}
