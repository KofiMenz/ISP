/**
 * Demo data seed — realistic Ghanaian ISP demo records for the live demo.
 * Idempotent: safe to run multiple times (keyed on unique business fields).
 *
 * Run: DATABASE_URL=... npx tsx prisma/seed-demo.ts
 * Run AFTER prisma/seed.ts (needs tenant + admin to exist).
 */
import { PrismaClient } from "@prisma/client";
import { createHash, randomInt } from "crypto";
import { VOUCHER_ALPHABET, VOUCHER_CODE_LENGTH } from "@mindeye/shared";

const prisma = new PrismaClient();
const TENANT_SLUG = "mindeye-cr8tive";

function voucherCodeHash(code: string) {
  return createHash("sha256").update(code.trim().toUpperCase()).digest("hex");
}

function genCode() {
  const chars: string[] = [];
  for (let i = 0; i < VOUCHER_CODE_LENGTH; i++) chars.push(VOUCHER_ALPHABET[randomInt(VOUCHER_ALPHABET.length)]);
  const raw = chars.join("");
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8)}`;
}

async function main() {
  const tenant = await prisma.tenant.findUniqueOrThrow({ where: { slug: TENANT_SLUG } });
  const tid = tenant.id;
  const now = new Date();
  const days = (n: number) => new Date(now.getTime() + n * 86400_000);

  // ---------- Locations ----------
  const accra = await prisma.location.upsert({
    where: { id: `${tid}-loc-accra` },
    update: {},
    create: { id: `${tid}-loc-accra`, tenantId: tid, name: "Accra", type: "CITY" },
  });
  const areas = ["Osu", "East Legon", "Spintex", "Adenta", "Tema", "Lapaz", "Kaneshie"];
  const locIds: string[] = [];
  for (const [i, name] of areas.entries()) {
    const id = `${tid}-loc-${i}`;
    const loc = await prisma.location.upsert({
      where: { id },
      update: {},
      create: { id, tenantId: tid, name, type: "AREA", parentId: accra.id },
    });
    locIds.push(loc.id);
  }

  // ---------- Packages ----------
  const gb = (n: number) => BigInt(n) * BigInt(1024) ** BigInt(3);
  const pkgDefs = [
    { name: "1 Hour Unlimited", type: "HOURLY", price: 2, serviceType: "HOTSPOT", durationMinutes: 60, dataLimitBytes: null, downloadKbps: 5000, uploadKbps: 2000 },
    { name: "Day Pass 5GB", type: "DAILY", price: 5, serviceType: "HOTSPOT", durationMinutes: 1440, dataLimitBytes: gb(5), downloadKbps: 5000, uploadKbps: 2000 },
    { name: "Weekly Unlimited", type: "WEEKLY", price: 20, serviceType: "HOTSPOT", durationMinutes: 10080, dataLimitBytes: null, downloadKbps: 8000, uploadKbps: 3000 },
    { name: "Monthly 30GB", type: "MONTHLY", price: 50, serviceType: "HOTSPOT", durationMinutes: null, dataLimitBytes: gb(30), validityDays: 30, downloadKbps: 10000, uploadKbps: 4000 },
    { name: "Home Fibre 20Mbps", type: "MONTHLY", price: 80, serviceType: "PPPOE", durationMinutes: null, dataLimitBytes: null, validityDays: 30, downloadKbps: 20480, uploadKbps: 10240 },
    { name: "Home Fibre 50Mbps", type: "MONTHLY", price: 150, serviceType: "PPPOE", durationMinutes: null, dataLimitBytes: null, validityDays: 30, downloadKbps: 51200, uploadKbps: 25600 },
    { name: "Business Fibre 100Mbps", type: "MONTHLY", price: 300, serviceType: "PPPOE", durationMinutes: null, dataLimitBytes: null, validityDays: 30, downloadKbps: 102400, uploadKbps: 51200 },
    { name: "Quarterly Unlimited", type: "QUARTERLY", price: 120, serviceType: "HOTSPOT", durationMinutes: null, dataLimitBytes: null, validityDays: 90, downloadKbps: 10000, uploadKbps: 4000 },
  ] as const;

  const pkgs: Record<string, { id: string; price: number }> = {};
  for (const p of pkgDefs) {
    const existing = await prisma.package.findFirst({ where: { tenantId: tid, name: p.name } });
    const pkg = existing ?? await prisma.package.create({
      data: {
        tenantId: tid,
        name: p.name,
        description: `${p.name} — demo package`,
        type: p.type as never,
        price: p.price,
        currency: "GHS",
        serviceType: p.serviceType as never,
        durationMinutes: p.durationMinutes ?? null,
        dataLimitBytes: p.dataLimitBytes === null ? null : (p.dataLimitBytes as unknown as bigint),
        downloadKbps: p.downloadKbps,
        uploadKbps: p.uploadKbps,
        validityDays: "validityDays" in p ? (p as { validityDays?: number }).validityDays ?? null : null,
      },
    });
    pkgs[p.name] = { id: pkg.id, price: p.price };
  }

  // ---------- Customers ----------
  const customers = [
    ["Ama Serwaa", "0244123456", "HOME"], ["Kofi Annan", "0552099887", "HOME"],
    ["Abena Osei", "0203456712", "HOME"], ["Yaw Darko", "0277889900", "HOME"],
    ["Efua Mensah", "0245566778", "HOME"], ["Kojo Appiah", "0544332211", "HOME"],
    ["Adjoa Frimpong", "0209988776", "RESIDENTIAL"], ["Nana Akuffo", "0556677889", "RESIDENTIAL"],
    ["Selorm Agbozo", "0241122334", "BUSINESS"], ["Mawuli Doe", "0207766554", "BUSINESS"],
    ["Esi Quarshie", "0273344556", "COMMERCIAL"], ["Fiifi Asante", "0248899001", "OTHER"],
  ] as const;

  const custIds: string[] = [];
  for (const [i, [name, phone, cat]] of customers.entries()) {
    const code = `CUST-${String(i + 1).padStart(4, "0")}`;
    const existing = await prisma.customer.findFirst({ where: { tenantId: tid, customerCode: code } });
    const c = existing ?? await prisma.customer.create({
      data: {
        tenantId: tid,
        customerCode: code,
        fullName: name,
        phone,
        email: `${name.toLowerCase().replace(/\s+/g, ".")}@example.com`,
        category: cat as never,
        status: "ACTIVE" as never,
        locationId: locIds[i % locIds.length],
      },
    });
    custIds.push(c.id);
  }

  // ---------- Subscriptions ----------
  const subPlans: Array<[number, string, string]> = [
    [0, "Monthly 30GB", "ACTIVE"], [1, "Home Fibre 20Mbps", "ACTIVE"], [2, "Day Pass 5GB", "EXPIRED"],
    [3, "Weekly Unlimited", "ACTIVE"], [4, "Home Fibre 50Mbps", "ACTIVE"], [5, "Monthly 30GB", "PENDING"],
    [6, "Business Fibre 100Mbps", "ACTIVE"], [7, "Quarterly Unlimited", "EXPIRED"],
    [8, "Monthly 30GB", "ACTIVE"], [9, "Home Fibre 20Mbps", "SUSPENDED"], [10, "Day Pass 5GB", "ACTIVE"],
    [11, "Weekly Unlimited", "PENDING"],
  ];
  for (const [ci, pkgName, status] of subPlans) {
    const exists = await prisma.subscription.findFirst({
      where: { tenantId: tid, customerId: custIds[ci], packageId: pkgs[pkgName].id },
    });
    if (exists) continue;
    const active = status === "ACTIVE";
    await prisma.subscription.create({
      data: {
        tenantId: tid,
        customerId: custIds[ci],
        packageId: pkgs[pkgName].id,
        status: status as never,
        startsAt: days(-10),
        activatedAt: active ? days(-10) : null,
        expiresAt: active ? days(20) : days(-2),
        source: "MANUAL" as never,
      },
    });
  }

  // ---------- Agents ----------
  const agent = await prisma.agent.upsert({
    where: { id: `${tid}-agent-yaw` },
    update: {},
    create: { id: `${tid}-agent-yaw`, tenantId: tid, name: "Yaw Boateng", phone: "0247001122", email: "yaw.boateng@example.com", commissionRate: 10 },
  });

  // ---------- Voucher batches + vouchers ----------
  async function makeBatch(name: string, pkgName: string, count: number, agentId?: string) {
    let batch = await prisma.voucherBatch.findFirst({ where: { tenantId: tid, name } });
    if (!batch) {
      batch = await prisma.voucherBatch.create({
        data: {
          tenantId: tid, name, packageId: pkgs[pkgName].id, price: pkgs[pkgName].price,
          currency: "GHS", totalCount: count, agentId: agentId ?? null, expiresAt: days(60),
        },
      });
      const statuses = ["UNSOLD", "UNSOLD", "UNSOLD", "UNSOLD", "SOLD", "SOLD", "ACTIVATED"] as const;
      for (let i = 0; i < count; i++) {
        const code = genCode();
        await prisma.voucher.create({
          data: {
            tenantId: tid, batchId: batch.id, packageId: pkgs[pkgName].id, code,
            codeHash: voucherCodeHash(code), status: statuses[i % statuses.length] as never,
            price: pkgs[pkgName].price, currency: "GHS",
            activatedAt: statuses[i % statuses.length] === "ACTIVATED" ? days(-1) : null,
            redeemedAt: statuses[i % statuses.length] === "SOLD" ? days(-2) : null,
            redeemedBy: statuses[i % statuses.length] === "SOLD" ? custIds[i % custIds.length] : null,
          },
        });
      }
    }
    return batch;
  }
  await makeBatch("Accra Launch — Monthly 30GB", "Monthly 30GB", 60);
  await makeBatch("Agent Batch — Weekly Unlimited", "Weekly Unlimited", 40, agent.id);
  await makeBatch("Promo — Day Pass 5GB", "Day Pass 5GB", 100);

  // ---------- Invoices + payments ----------
  const invoiceSpecs: Array<[number, string, number, string]> = [
    [0, "INV-2026-0001", 50, "PAID"], [1, "INV-2026-0002", 80, "PAID"], [4, "INV-2026-0003", 150, "PAID"],
    [8, "INV-2026-0004", 50, "ISSUED"], [6, "INV-2026-0005", 300, "PARTIALLY_PAID"], [3, "INV-2026-0006", 20, "ISSUED"],
  ];
  for (const [ci, num, amount, status] of invoiceSpecs) {
    const exists = await prisma.invoice.findFirst({ where: { tenantId: tid, invoiceNumber: num } });
    if (exists) continue;
    const tax = Math.round(amount * 0.15 * 100) / 100; // 15% NHIL/GETFund-style levies approx
    const total = amount + tax;
    const paid = status === "PAID" ? total : status === "PARTIALLY_PAID" ? Math.round(total / 2 * 100) / 100 : 0;
    const invoice = await prisma.invoice.create({
      data: {
        tenantId: tid, customerId: custIds[ci], invoiceNumber: num, status: status as never,
        subtotal: amount, taxAmount: tax, total, amountPaid: paid, currency: "GHS",
        dueDate: days(7), issuedAt: days(-5), paidAt: status === "PAID" ? days(-4) : null,
        items: { create: [{ description: "Monthly internet subscription", quantity: 1, unitPrice: amount, amount }] },
      },
    });
    if (paid > 0) {
      const pay = await prisma.payment.create({
        data: {
          tenantId: tid, customerId: custIds[ci], invoiceId: invoice.id, amount: paid,
          currency: "GHS", method: status === "PARTIALLY_PAID" ? "MOBILE_MONEY" : "CASH",
          status: "SUCCESS" as never, provider: status === "PARTIALLY_PAID" ? "mtn_momo" : "manual",
          paidAt: days(-4),
        },
      });
      await prisma.transaction.create({
        data: { tenantId: tid, type: "PAYMENT" as never, reference: num, amount: paid, currency: "GHS", description: `Invoice ${num}`, customerId: custIds[ci], paymentId: pay.id, createdAt: days(-4) },
      });
    }
  }

  const counts = {
    customers: await prisma.customer.count({ where: { tenantId: tid } }),
    packages: await prisma.package.count({ where: { tenantId: tid } }),
    subscriptions: await prisma.subscription.count({ where: { tenantId: tid } }),
    vouchers: await prisma.voucher.count({ where: { tenantId: tid } }),
    invoices: await prisma.invoice.count({ where: { tenantId: tid } }),
  };
  console.log("Demo seed complete:", counts);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
