import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MODULES } from "@/lib/modules";
import { Card } from "@/components/ui/card";

export function generateStaticParams() {
  return MODULES.filter((m) => m.slug !== "dashboard").map((m) => ({ module: m.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ module: string }>;
}): Promise<Metadata> {
  const { module } = await params;
  const item = MODULES.find((m) => m.slug === module);
  return { title: item?.label ?? "Module" };
}

export default async function ModulePage({
  params,
}: {
  params: Promise<{ module: string }>;
}) {
  const { module } = await params;
  const item = MODULES.find((m) => m.slug === module && m.slug !== "dashboard");
  if (!item) notFound();

  const Icon = item.icon;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-3 text-2xl font-bold text-slate-900 dark:text-white">
          <Icon className="h-6 w-6 text-brand-teal-600" />
          {item.label}
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          This module is scheduled for Phase {item.phase} of the build. The navigation shell,
          permissions model and database schema for it are already in place.
        </p>
      </div>
      <Card className="p-8 text-center">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Functional UI and API endpoints for <strong>{item.label}</strong> will be implemented in
          Phase {item.phase}. No placeholder data is displayed.
        </p>
      </Card>
    </div>
  );
}
