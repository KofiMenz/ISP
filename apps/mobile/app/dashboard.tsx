import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { api, getToken } from "../src/api";

interface Stats {
  customers?: { total: number; active: number; suspended: number };
  subscriptions?: { active: number; pending: number; expired: number };
  routers?: { total: number; online: number; offline: number };
  revenue?: { today: number; month: number; currency: string };
  sessions?: { activeRadius: number };
  vouchers?: { redeemedToday: number; redeemedThisMonth: number };
  outstanding?: { amount: number };
  expiringSubscriptions?: number;
}

function Card({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <View className="mb-3 rounded-xl bg-white p-4 shadow-sm">
      <Text className="text-xs uppercase tracking-wide text-slate-500">{label}</Text>
      <Text className="mt-1 text-2xl font-bold text-slate-900">{value}</Text>
      {sub ? <Text className="mt-1 text-xs text-slate-400">{sub}</Text> : null}
    </View>
  );
}

export default function Dashboard() {
  const router = useRouter();
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!getToken()) { router.replace("/"); return; }
    try {
      setStats(await api.dashboard() as Stats);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
    }
  }, [router]);

  useEffect(() => { void load(); }, [load]);

  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  if (!stats && !error) return <ActivityIndicator className="mt-10" />;

  return (
    <ScrollView className="flex-1 bg-slate-100" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />} contentContainerClassName="p-4">
      {error ? <Text className="mb-3 text-sm text-red-600">{error}</Text> : null}
      <View className="mb-2 flex-row">
        <Pressable onPress={() => router.push("/customers")} className="mr-2 flex-1 items-center rounded-lg bg-white py-3 shadow-sm">
          <Text className="text-xs text-slate-500">Customers</Text>
          <Text className="text-lg font-bold">{stats?.customers?.total ?? "—"}</Text>
        </Pressable>
        <Pressable onPress={() => router.push("/vouchers")} className="flex-1 items-center rounded-lg bg-white py-3 shadow-sm">
          <Text className="text-xs text-slate-500">Vouchers</Text>
          <Text className="text-lg font-bold">{stats?.vouchers?.redeemedThisMonth ?? "—"}</Text>
        </Pressable>
      </View>
      <Card label="Revenue today" value={`${stats?.revenue?.currency ?? "GHS"} ${stats?.revenue?.today ?? "—"}`} sub={`${stats?.revenue?.month ?? "—"} this month`} />
      <Card label="Active subscriptions" value={String(stats?.subscriptions?.active ?? "—")} sub={`${stats?.sessions?.activeRadius ?? 0} online RADIUS sessions`} />
      <Card label="Routers" value={`${stats?.routers?.online ?? "—"} / ${stats?.routers?.total ?? "—"} online`} sub={`${stats?.routers?.offline ?? 0} offline`} />
      <Card label="Outstanding" value={`GHS ${stats?.outstanding?.amount ?? "—"}`} sub={`${stats?.expiringSubscriptions ?? 0} subs expiring ≤3d`} />
      <Pressable onPress={() => router.push("/network")} className="mt-2 items-center rounded-lg bg-navy-900 py-3">
        <Text className="font-semibold text-white">Network & sessions →</Text>
      </Pressable>
    </ScrollView>
  );
}
