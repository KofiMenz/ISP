import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { AgentStatus, CommissionStatus, WalletOwnerType } from "@mindeye/database";
import { AgentsService } from "./agents.service";
import { RequirePermissions } from "../common/decorators/auth.decorators";
import { PERMISSIONS } from "@mindeye/shared";
import { CurrentUser, type AuthPrincipal } from "../common/decorators/current-user.decorator";
import { BadRequestException } from "@nestjs/common";
import { IsEnum, IsNumber, IsOptional, IsString, MinLength } from "class-validator";

class AgentDto {
  @IsString() @MinLength(2) name!: string;
  @IsString() @MinLength(10) phone!: string;
  @IsOptional() @IsString() email?: string;
  @IsOptional() @IsNumber() commissionRate?: number;
}

class AgentUpdateDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() email?: string;
  @IsOptional() @IsEnum(AgentStatus) status?: AgentStatus;
  @IsOptional() @IsNumber() commissionRate?: number;
}

class ResellerDto {
  @IsString() @MinLength(2) name!: string;
  @IsString() @MinLength(10) phone!: string;
  @IsOptional() @IsString() email?: string;
  @IsOptional() @IsString() businessName?: string;
  @IsOptional() @IsNumber() commissionRate?: number;
}

class SaleDto {
  @IsString() agentId!: string;
  @IsNumber() amount!: number;
  @IsString() description!: string;
}

class WalletAdjustDto {
  @IsEnum(WalletOwnerType) ownerType!: WalletOwnerType;
  @IsString() ownerId!: string;
  @IsNumber() delta!: number;
  @IsString() @MinLength(3) reason!: string;
}

@ApiTags("Agents & Resellers")
@ApiBearerAuth()
@Controller()
export class AgentsController {
  constructor(private readonly agents: AgentsService) {}

  private tid(u: AuthPrincipal): string {
    if (!u.tenantId) throw new BadRequestException("Tenant context required");
    return u.tenantId;
  }

  // ----- Agents -----
  @Get("agents")
  @RequirePermissions(PERMISSIONS.AGENTS_READ)
  listAgents(@CurrentUser() u: AuthPrincipal, @Query("status") status?: AgentStatus, @Query("search") search?: string) {
    return this.agents.listAgents(this.tid(u), { status, search });
  }

  @Post("agents")
  @RequirePermissions(PERMISSIONS.AGENTS_WRITE)
  createAgent(@CurrentUser() u: AuthPrincipal, @Body() dto: AgentDto) {
    return this.agents.createAgent(this.tid(u), dto, u);
  }

  @Patch("agents/:id")
  @RequirePermissions(PERMISSIONS.AGENTS_WRITE)
  updateAgent(@CurrentUser() u: AuthPrincipal, @Param("id") id: string, @Body() dto: AgentUpdateDto) {
    return this.agents.updateAgent(this.tid(u), id, dto, u);
  }

  @Post("agents/sales")
  @RequirePermissions(PERMISSIONS.AGENTS_WRITE)
  @ApiOperation({ summary: "Record an agent voucher/package sale → commission accrual" })
  recordSale(@CurrentUser() u: AuthPrincipal, @Body() dto: SaleDto) {
    return this.agents.recordSale(this.tid(u), dto.agentId, dto.amount, dto.description, u);
  }

  @Get("agents/me/stats")
  @ApiOperation({ summary: "Agent self-service stats (own commissions, wallet, sales)" })
  myStats(@CurrentUser() u: AuthPrincipal) {
    return this.agents.myStats(u);
  }

  // ----- Resellers -----
  @Get("resellers")
  @RequirePermissions(PERMISSIONS.AGENTS_READ)
  listResellers(@CurrentUser() u: AuthPrincipal) {
    return this.agents.listResellers(this.tid(u));
  }

  @Post("resellers")
  @RequirePermissions(PERMISSIONS.AGENTS_WRITE)
  createReseller(@CurrentUser() u: AuthPrincipal, @Body() dto: ResellerDto) {
    return this.agents.createReseller(this.tid(u), dto, u);
  }

  // ----- Wallets & commissions -----
  @Get("wallets/:ownerType/:ownerId")
  @RequirePermissions(PERMISSIONS.AGENTS_READ)
  wallet(@CurrentUser() u: AuthPrincipal, @Param("ownerType") ownerType: WalletOwnerType, @Param("ownerId") ownerId: string) {
    return this.agents.wallet(this.tid(u), ownerType, ownerId);
  }

  @Post("wallets/adjust")
  @RequirePermissions(PERMISSIONS.AGENTS_WRITE)
  adjustWallet(@CurrentUser() u: AuthPrincipal, @Body() dto: WalletAdjustDto) {
    return this.agents.adjustWallet(this.tid(u), dto.ownerType, dto.ownerId, dto.delta, dto.reason, u);
  }

  @Get("commissions")
  @RequirePermissions(PERMISSIONS.AGENTS_READ)
  commissions(@CurrentUser() u: AuthPrincipal, @Query("agentId") agentId?: string, @Query("status") status?: CommissionStatus) {
    return this.agents.listCommissions(this.tid(u), { agentId, status });
  }

  @Post("commissions/:id/settle")
  @RequirePermissions(PERMISSIONS.AGENTS_WRITE)
  settle(@CurrentUser() u: AuthPrincipal, @Param("id") id: string) {
    return this.agents.settleCommission(this.tid(u), id, u);
  }
}
