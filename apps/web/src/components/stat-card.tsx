import { Card } from "@/components/ui/card";
import clsx from "clsx";

interface StatCardProps {
  label: string;
  value?: string | number | null;
  hint?: string;
  tone?: "default" | "success" | "warning" | "danger";
}

export function StatCard({ label, value, hint, tone = "default" }: StatCardProps) {
  const toneDot = {
    default: "bg-slate-300 dark:bg-slate-600",
    success: "bg-emerald-500",
    warning: "bg-amber-500",
    danger: "bg-rose-500",
  }[tone];

  return (
    <Card className="p-4">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{label}</p>
        <span className={clsx("h-2 w-2 rounded-full", toneDot)} />
      </div>
      <p
        className={clsx(
          "mt-2 text-2xl font-semibold",
          value === null || value === undefined
            ? "text-slate-400 dark:text-slate-500"
            : "text-slate-900 dark:text-white",
        )}
      >
        {value ?? "—"}
      </p>
      {hint && <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">{hint}</p>}
    </Card>
  );
}
