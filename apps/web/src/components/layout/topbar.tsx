"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { LogOut, Menu, Moon, Search, ShieldCheck, Sun, X } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import { useAuth } from "@/components/auth-provider";
import { MODULES } from "@/lib/modules";
import Link from "next/link";

export function Topbar() {
  const { theme, toggle } = useTheme();
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const [mobileNav, setMobileNav] = useState(false);

  const current = MODULES.find((m) => pathname === `/${m.slug}` || pathname.startsWith(`/${m.slug}/`));
  if (pathname.startsWith("/portal") || pathname === "/login") return null;

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90 sm:px-6">
      <button
        className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
        onClick={() => setMobileNav((v) => !v)}
        aria-label="Toggle navigation"
      >
        {mobileNav ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </button>

      <div className="hidden min-w-0 flex-1 items-center sm:flex">
        <div className="relative w-full max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            placeholder="Search customers, vouchers, invoices…"
            className="input pl-9"
            disabled
            title="Search is enabled in Phase 3+"
          />
        </div>
      </div>

      <div className="ml-auto flex items-center gap-2">
        <span className="hidden text-sm text-slate-500 md:inline dark:text-slate-400">
          {current?.label ?? "Dashboard"}
        </span>
        <button
          onClick={toggle}
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          aria-label="Toggle dark mode"
        >
          {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </button>
        {loading ? (
          <div className="h-9 w-9 animate-pulse rounded-full bg-slate-200 dark:bg-slate-800" />
        ) : user ? (
          <div className="flex items-center gap-2">
            <div className="text-right leading-tight">
              <p className="max-w-[10rem] truncate text-sm font-medium text-slate-700 dark:text-slate-200">
                {user.email}
              </p>
              <p className="text-xs text-slate-400">{user.roles.join(", ") || "staff"}</p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-navy-800 text-sm font-semibold text-white dark:bg-brand-teal-600">
              {user.email.slice(0, 2).toUpperCase()}
            </div>
            <Link
              href="/security"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              aria-label="Security settings"
              title="Security"
            >
              <ShieldCheck className="h-5 w-5" />
            </Link>
            <button
              onClick={() => void logout().then(() => (window.location.href = "/login"))}
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="h-5 w-5" />
            </button>
          </div>
        ) : (
          <Link
            href="/login"
            className="btn-primary !px-3 !py-1.5 text-xs"
          >
            Sign in
          </Link>
        )}
      </div>

      {mobileNav && (
        <nav className="absolute inset-x-0 top-16 z-40 max-h-[calc(100vh-4rem)] overflow-y-auto border-b border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 lg:hidden">
          {MODULES.map((m) => {
            const Icon = m.icon;
            return (
              <Link
                key={m.slug}
                href={`/${m.slug}`}
                onClick={() => setMobileNav(false)}
                className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Icon className="h-4 w-4" />
                {m.label}
              </Link>
            );
          })}
        </nav>
      )}
    </header>
  );
}
