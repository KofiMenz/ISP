import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { PrismaClient } from "@mindeye/database";

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super();
  }

  async onModuleInit() {
    try {
      await this.$connect();
      this.logger.log("Prisma connected to PostgreSQL");
    } catch (err) {
      this.logger.error(
        "Prisma failed to connect — is PostgreSQL running? (docker compose up -d postgres)",
        err instanceof Error ? err.stack : String(err),
      );
      // Do not crash the process in dev; health endpoint will report DB down.
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  async ping(): Promise<boolean> {
    try {
      await this.$queryRaw`SELECT 1`;
      return true;
    } catch {
      return false;
    }
  }
}
