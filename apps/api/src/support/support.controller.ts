import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from "@nestjs/swagger";
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from "class-validator";
import { Type } from "class-transformer";
import { PERMISSIONS } from "@mindeye/shared";
import { SupportService } from "./support.service";
import { RequirePermissions } from "../common/decorators/auth.decorators";
import { CurrentUser, type AuthPrincipal } from "../common/decorators/current-user.decorator";

class CreateTicketDto {
  @ApiPropertyOptional()
  @IsString()
  @IsNotEmpty()
  customerId!: string;

  @ApiPropertyOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  subject!: string;

  @ApiPropertyOptional()
  @IsString()
  @IsNotEmpty()
  description!: string;

  @ApiPropertyOptional({ enum: ["LOW", "NORMAL", "HIGH", "URGENT"] })
  @IsOptional()
  @IsIn(["LOW", "NORMAL", "HIGH", "URGENT"])
  priority?: string;
}

class UpdateTicketDto {
  @ApiPropertyOptional({ enum: ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"] })
  @IsOptional()
  @IsIn(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"])
  status?: string;

  @ApiPropertyOptional({ enum: ["LOW", "NORMAL", "HIGH", "URGENT"] })
  @IsOptional()
  @IsIn(["LOW", "NORMAL", "HIGH", "URGENT"])
  priority?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  assignedToId?: string;
}

class ListTicketsQuery {
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  limit?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  search?: string;
  @ApiPropertyOptional({ enum: ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"] })
  @IsOptional() @IsIn(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]) status?: string;
  @ApiPropertyOptional({ enum: ["LOW", "NORMAL", "HIGH", "URGENT"] })
  @IsOptional() @IsIn(["LOW", "NORMAL", "HIGH", "URGENT"]) priority?: string;
}

@ApiTags("support")
@ApiBearerAuth()
@Controller("support/tickets")
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.CUSTOMERS_READ)
  @ApiOperation({ summary: "List support tickets" })
  list(@Query() query: ListTicketsQuery, @CurrentUser() actor: AuthPrincipal) {
    return this.support.list(query, actor);
  }

  @Get(":id")
  @RequirePermissions(PERMISSIONS.CUSTOMERS_READ)
  get(@Param("id") id: string, @CurrentUser() actor: AuthPrincipal) {
    return this.support.getById(id, actor);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.CUSTOMERS_WRITE)
  create(@Body() dto: CreateTicketDto, @CurrentUser() actor: AuthPrincipal) {
    return this.support.create(dto, actor);
  }

  @Patch(":id")
  @RequirePermissions(PERMISSIONS.CUSTOMERS_WRITE)
  update(@Param("id") id: string, @Body() dto: UpdateTicketDto, @CurrentUser() actor: AuthPrincipal) {
    return this.support.update(id, dto, actor);
  }
}
