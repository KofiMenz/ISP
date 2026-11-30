import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { PrismaService } from "../prisma/prisma.service";

@ApiTags("health")
@Controller("health")
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: "Liveness probe" })
  liveness() {
    return {
      status: "ok",
      service: "mindeye-isp-billing-api",
      timestamp: new Date().toISOString(),
    };
  }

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
