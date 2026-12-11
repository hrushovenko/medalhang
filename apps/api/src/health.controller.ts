import { Controller, Get } from "@nestjs/common";

// GET /api/health: used by Playwright to know the API is up.
@Controller()
export class HealthController {
  @Get("health")
  health() {
    return { ok: true };
  }
}
