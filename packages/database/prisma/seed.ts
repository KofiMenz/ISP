/**
 * Database seed — creates system roles/permissions and a super admin.
 * Idempotent: safe to run multiple times.
 *
 * Run: npm run db:seed
 * Requires DATABASE_URL and migrations applied.
 */
import { PrismaClient, TenantStatus } from "@prisma/client";
import { hash } from "@node-rs/argon2";
import { PERMISSIONS, ROLE_PERMISSION_MAP, ROLES } from "@mindeye/shared";

const prisma = new PrismaClient();

async function main() {
  // 1. Permissions
  for (const key of Object.values(PERMISSIONS)) {
    await prisma.permission.upsert({
      where: { key },
      update: {},
      create: { key },
    });
  }

  // 2. System roles (tenantId = null) with default permissions.
  // NOTE: Postgres treats NULL tenantId as distinct in unique indexes, so we
  // cannot use @@unique([tenantId, name]) for upsert — find-then-write instead.
  for (const [roleName, perms] of Object.entries(ROLE_PERMISSION_MAP)) {
    let role = await prisma.role.findFirst({
      where: { name: roleName, isSystem: true, tenantId: null },
    });
    role ??= await prisma.role.create({
      data: { name: roleName, isSystem: true },
    });

    for (const permKey of perms) {
      const perm = await prisma.permission.findUniqueOrThrow({ where: { key: permKey } });
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: perm.id } },
        update: {},
        create: { roleId: role.id, permissionId: perm.id },
      });
    }
  }

  // 3. Default tenant (MindsEYE Cr8tive Ltd.) — only if none exists
  const tenantName = process.env.SEED_TENANT_NAME || "MindsEYE Cr8tive Ltd.";
  let tenant = await prisma.tenant.findFirst({ where: { name: tenantName } });
  if (!tenant) {
    tenant = await prisma.tenant.create({
      data: {
        name: tenantName,
        slug: "mindeye-cr8tive",
        status: TenantStatus.ACTIVE,
        plan: "enterprise",
        timezone: "Africa/Accra",
        currency: "GHS",
      },
    });
  }

  // 4. Super admin user
  const email = process.env.SEED_ADMIN_EMAIL || "admin@mindeye.local";
  const password = process.env.SEED_ADMIN_PASSWORD || "ChangeMe!123";
  const passwordHash = await hash(password);

  let admin = await prisma.user.findFirst({ where: { email, tenantId: tenant.id } });
  if (!admin) {
    admin = await prisma.user.create({
      data: {
        tenantId: tenant.id,
        email,
        passwordHash,
        fullName: "MindsEYE Super Admin",
        isSuperAdmin: true,
      },
    });
  }

  const ownerRole = await prisma.role.findFirstOrThrow({
    where: { name: ROLES.SUPER_ADMIN, isSystem: true },
  });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: admin.id, roleId: ownerRole.id } },
    update: {},
    create: { userId: admin.id, roleId: ownerRole.id },
  });

  // eslint-disable-next-line no-console
  console.log(`Seed complete. Tenant: ${tenant.name} (${tenant.id})`);
  // eslint-disable-next-line no-console
  console.log(`Admin: ${email} — change the default password immediately.`);
}

main()
  .catch((e) => {
    // eslint-disable-next-line no-console
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
