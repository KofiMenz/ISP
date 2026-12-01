import Link from "next/link";
import { WifiOff } from "lucide-react";
import { APP_NAME } from "@mindeye/shared";

export const metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
      <WifiOff className="h-12 w-12 text-slate-400" />
      <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">You&apos;re offline</h1>
      <p className="mt-2 max-w-sm text-sm text-slate-500 dark:text-slate-400">
        {APP_NAME} needs a connection to load live billing and network data. Check your
        connection and try again.
      </p>
      <Link href="/dashboard" className="btn-primary mt-6">
        Retry
      </Link>
    </div>
  );
}
