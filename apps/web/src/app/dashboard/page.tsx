import type { Metadata } from "next";
import { getApiHealth, getApiReadiness } from "@/lib/api";
import { StatCard } from "@/components/stat-card";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

const STAT_LABELS = [
  "Total subscribers",
  "Active subscribers",
  "Online hotspot users",
  "Online PPPoE users",
  "Routers online",
  "Today's revenue",
  "Monthly revenue",
  "Outstanding invoices",
] as const;

export default async function DashboardPage() {
  const [health, readiness] = await Promise.all([getApiHealth(), getApiReadiness()]);
  const apiUp = health !== null;
  const dbUp = readiness?.checks?.database === "up";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Executive Dashboard</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Live operational statistics across your network and billing.
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <span
            className={
              apiUp
                ? "rounded-full bg-emerald-100 px-3 py-1 font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                : "rounded-full bg-rose-100 px-3 py-1 font-medium text-rose-700 dark:bg-rose-950 dark:text-rose-300"
            }
          >
            API {apiUp ? "online" : "offline"}
          </span>
          <span
            className={
              dbUp
                ? "rounded-full bg-emerald-100 px-3 py-1 font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                : "rounded-full bg-amber-100 px-3 py-1 font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-300"
            }
          >
            Database {dbUp ? "connected" : "unavailable"}
          </span>
        </div>
      </div>

      {!apiUp && (
        <Card className="border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          The API is not reachable. Start it with <code>npm run dev:api</code> and ensure{" "}
          <code>docker compose up -d postgres redis</code> is running. Statistics will populate
          automatically once connected — no placeholder data is shown.
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {STAT_LABELS.map((label) => (
          <StatCard
            key={label}
            label={label}
            value={null}
            hint={apiUp ? "Awaiting stats endpoint (Phase 12)" : "API offline"}
          />
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Revenue trend</h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Chart renders from live payment data once the billing module lands (Phase 8).
          </p>
        </Card>
        <Card className="p-5">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Customer growth</h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            Chart renders from live customer records once customer management lands (Phase 3).
          </p>
        </Card>
      </div>
    </div>
  );
}
