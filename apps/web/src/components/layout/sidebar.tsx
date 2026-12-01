"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import { MODULES } from "@/lib/modules";
import { APP_NAME, APP_OWNER } from "@mindeye/shared";

export function Sidebar() {
  const pathname = usePathname();
  if (pathname.startsWith("/portal") || pathname === "/login") return null;

  return (
    <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:flex">
      <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-5 dark:border-slate-800">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-navy-900 text-sm font-bold text-white dark:bg-brand-teal-600">
          ME
        </div>
        <div className="leading-tight">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">{APP_NAME}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{APP_OWNER}</p>
        </div>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        {MODULES.map((m) => {
          const href = `/${m.slug}`;
          const active = pathname === href || pathname.startsWith(`${href}/`);
          const Icon = m.icon;
          return (
            <Link
              key={m.slug}
              href={href}
              className={clsx(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-brand-navy-50 text-brand-navy-800 dark:bg-brand-teal-950 dark:text-brand-teal-300"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="flex-1">{m.label}</span>
              {m.phase > 1 && (
                <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  P{m.phase}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-slate-200 p-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        v0.1.0 — Phase 1 foundation
      </div>
    </aside>
  );
}
