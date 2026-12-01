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
import { PERMISSIONS } from "@mindeye/shared";
import { UsersService } from "./users.service";
import {
  CreateUserDto,
  ListUsersQueryDto,
  ResetPasswordDto,
  UpdateUserDto,
} from "./dto/user.dto";
import { RequirePermissions } from "../common/decorators/auth.decorators";
import { CurrentUser, type AuthPrincipal } from "../common/decorators/current-user.decorator";

@ApiTags("users")
@ApiBearerAuth()
@Controller("users")
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.STAFF_READ)
  @ApiOperation({ summary: "List staff users (tenant-scoped, paginated)" })
  list(@Query() query: ListUsersQueryDto, @CurrentUser() actor: AuthPrincipal) {
    return this.users.list(query, actor);
  }

  @Get(":id")
  @RequirePermissions(PERMISSIONS.STAFF_READ)
  get(@Param("id") id: string, @CurrentUser() actor: AuthPrincipal) {
    return this.users.getById(id, actor);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.STAFF_WRITE)
  @ApiOperation({ summary: "Create a staff user with role assignments" })
  create(@Body() dto: CreateUserDto, @CurrentUser() actor: AuthPrincipal) {
    return this.users.create(dto, actor);
  }

  @Patch(":id")
  @RequirePermissions(PERMISSIONS.STAFF_WRITE)
  update(
    @Param("id") id: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() actor: AuthPrincipal,
  ) {
    return this.users.update(id, dto, actor);
  }

  @Post(":id/reset-password")
  @RequirePermissions(PERMISSIONS.STAFF_WRITE)
  resetPassword(
    @Param("id") id: string,
    @Body() dto: ResetPasswordDto,
    @CurrentUser() actor: AuthPrincipal,
  ) {
    return this.users.resetPassword(id, dto, actor);
  }

  @Post(":id/suspend")
  @RequirePermissions(PERMISSIONS.STAFF_WRITE)
  suspend(@Param("id") id: string, @CurrentUser() actor: AuthPrincipal) {
    return this.users.suspend(id, actor);
  }
}
