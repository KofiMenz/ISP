import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "../prisma/prisma.service";
import { Public } from "../common/decorators/auth.decorators";

@ApiTags("health")
@Controller("health")
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: "Liveness probe" })
  liveness() {
    return {
      status: "ok",
      service: "mindeye-isp-billing-api",
      timestamp: new Date().toISOString(),
    };
  }

  @Public()
  @Get("ready")
  @ApiOperation({ summary: "Readiness probe — checks database connectivity" })
  async readiness() {
    const db = await this.prisma.ping();
    return {
      status: db ? "ready" : "degraded",
      checks: { database: db ? "up" : "down" },
      timestamp: new Date().toISOString(),
    };
  }
}
