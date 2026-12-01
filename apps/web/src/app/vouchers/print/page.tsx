"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import QRCode from "qrcode";
import { apiRequest } from "@/lib/auth-client";
import { APP_NAME, APP_OWNER } from "@mindeye/shared";

interface PrintVoucher {
  id: string;
  code: string;
  price: string | null;
  currency: string;
  package?: { name: string } | null;
}

function PrintSheet() {
  const params = useSearchParams();
  const batchId = params.get("batch") ?? "";
  const [vouchers, setVouchers] = useState<(PrintVoucher & { qr: string })[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiRequest<{ data: PrintVoucher[] }>(
          `/vouchers?batchId=${batchId}&limit=500&status=UNSOLD`,
        );
        const withQr = await Promise.all(
          res.data.map(async (v) => ({
            ...v,
            qr: await QRCode.toDataURL(`MIND-EYE-VOUCHER:${v.code}`, { width: 96, margin: 1 }),
          })),
        );
        setVouchers(withQr);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load vouchers");
      } finally {
        setLoading(false);
      }
    })();
  }, [batchId]);

  if (loading) return <p className="p-8 text-center">Loading vouchers…</p>;
  if (error) return <p className="p-8 text-center text-red-600">{error}</p>;
  if (vouchers.length === 0) return <p className="p-8 text-center">No unsold vouchers in this batch.</p>;

  return (
    <div className="mx-auto max-w-4xl p-6">
      <div className="mb-6 flex items-center justify-between print:hidden">
        <p className="text-sm text-slate-500">{vouchers.length} vouchers — ready to print</p>
        <button className="btn-primary" onClick={() => window.print()}>Print</button>
      </div>
      <div className="mb-4 text-center">
        <h1 className="text-lg font-bold">{APP_NAME}</h1>
        <p className="text-xs text-slate-500">{APP_OWNER} · Scratch or note the code to redeem</p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {vouchers.map((v) => (
          <div
            key={v.id}
            className="flex flex-col items-center rounded-lg border-2 border-dashed border-slate-300 p-3 text-center"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={v.qr} alt={`QR for ${v.code}`} className="h-20 w-20" />
            <p className="mt-1 font-mono text-sm font-bold tracking-wider">{v.code}</p>
            {v.package?.name && <p className="text-xs text-slate-500">{v.package.name}</p>}
            {v.price && (
              <p className="text-xs font-semibold text-brand-teal-700">
                {Number(v.price).toFixed(2)} {v.currency}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function VoucherPrintPage() {
  return (
    <Suspense fallback={<p className="p-8 text-center">Loading…</p>}>
      <PrintSheet />
    </Suspense>
  );
}
