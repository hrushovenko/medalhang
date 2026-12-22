import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { z } from "zod";
import {
  type CreateSeasonEntryInput,
  createSeasonEntrySchema,
  type PublicUser,
  type SeasonEntry,
  type SeasonQuery,
  seasonQuerySchema,
  type UpdateSeasonEntryInput,
  updateSeasonEntrySchema,
} from "@medalhang/shared";
import { ZodValidationPipe } from "../../common/zod-validation.pipe.js";
import { AuthGuard, CurrentUser } from "../auth/auth.guard.js";
import { SeasonService } from "./season.service.js";

// A malformed id would otherwise reach Postgres as a uuid and fail there with a 500.
const idParams = z.object({ id: z.string().uuid() });

// The current user's season. The guard on the class protects every route.
@Controller("me/season")
@UseGuards(AuthGuard)
export class SeasonController {
  constructor(private readonly season: SeasonService) {}

  @Get()
  list(
    @CurrentUser() user: PublicUser,
    @Query(new ZodValidationPipe(seasonQuerySchema)) query: SeasonQuery,
  ): Promise<SeasonEntry[]> {
    return this.season.list(user.id, query.year);
  }

  @Post()
  create(
    @CurrentUser() user: PublicUser,
    @Body(new ZodValidationPipe(createSeasonEntrySchema)) input: CreateSeasonEntryInput,
  ): Promise<SeasonEntry> {
    return this.season.create(user.id, input);
  }

  @Patch(":id")
  update(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParams)) { id }: { id: string },
    @Body(new ZodValidationPipe(updateSeasonEntrySchema)) input: UpdateSeasonEntryInput,
  ): Promise<SeasonEntry> {
    return this.season.update(user.id, id, input);
  }

  @Delete(":id")
  @HttpCode(204)
  remove(
    @CurrentUser() user: PublicUser,
    @Param(new ZodValidationPipe(idParams)) { id }: { id: string },
  ): Promise<void> {
    return this.season.remove(user.id, id);
  }
}
