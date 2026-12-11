import type { PipeTransform } from "@nestjs/common";
import type { ZodType, ZodTypeDef } from "zod";
import { parse } from "../lib/http.js";

// Validates @Body(), @Query() or @Param() with a Zod schema from @medalhang/shared.
// Reuses parse(), so a failure is the same 400 { error, details } as before.
// Usage: @Body(new ZodValidationPipe(createRaceSchema)) input: CreateRaceInput
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T, ZodTypeDef, unknown>) {}

  transform(value: unknown): T {
    return parse(this.schema, value);
  }
}
