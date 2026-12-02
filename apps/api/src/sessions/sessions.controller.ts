import { Controller, Get, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from "@nestjs/swagger";
import { IsIn, IsInt, IsOptional, IsString, Min } from "class-validator";
import { Type } from "class-transformer";
import { PERMISSIONS } from "@mindeye/shared";
import { PrismaService } from "../prisma/prisma.service";
import { RequirePermissions } from "../common/decorators/auth.decorators";
import { CurrentUser, type AuthPrincipal } from "../common/decorators/current-user.decorator";
import { BadRequestException } from "@nestjs/common";

class ListSessionsQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
  @ApiPropertyOptional({ default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;
  @ApiPropertyOptional({ enum: ["pppoe", "hotspot"] })
  @IsOptional()
  @IsIn(["pppoe", "hotspot"])
  serviceType?: string;
  @ApiPropertyOptional({ description: "active = not stopped" })
  @IsOptional()
  @IsString()
  state?: string;
}

@ApiTags("sessions")
@ApiBearerAuth()
@Controller("sessions")
export class SessionsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.SESSIONS_READ)
  @ApiOperation({ summary: "RADIUS session records (accounting history)" })
  async list(@Query() query: ListSessionsQueryDto, @CurrentUser() actor: AuthPrincipal) {
    if (!actor.tenantId) throw new BadRequestException("Tenant context required");
    const { page = 1, limit = 50, search, serviceType, state } = query;
    const where = {
      tenantId: actor.tenantId,
      ...(serviceType ? { serviceType } : {}),
      ...(state === "active" ? { stoppedAt: null } : {}),
      ...(state === "closed" ? { stoppedAt: { not: null } } : {}),
      ...(search
        ? {
            OR: [
              { username: { contains: search, mode: "insensitive" as const } },
              { framedIpAddress: { contains: search } },
              { callingStationId: { contains: search } },
            ],
          }
        : {}),
    };
    const [data, total, activeCount] = await Promise.all([
      this.prisma.radiusSession.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { startedAt: "desc" },
        include: { customer: { select: { id: true, customerCode: true, fullName: true } } },
      }),
      this.prisma.radiusSession.count({ where }),
      this.prisma.radiusSession.count({ where: { tenantId: actor.tenantId, stoppedAt: null } }),
    ]);
    return {
      data,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit), activeCount },
    };
  }
}
