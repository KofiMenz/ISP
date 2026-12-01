import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { api } from "../src/api";

interface RouterRow { id: string; name: string; host: string; status: string; manufacturer: string; lastSeenAt?: string | null }
interface SessionRow { id: string; username: string; ip?: string; serviceType?: string; uptime?: string }

export default function Network() {
  const router = useRouter();
  const [routers, setRouters] = useState<RouterRow[]>([]);
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [r, s] = await Promise.allSettled([api.routers(), api.sessions()]);
      const unwrap = <T,>(v: unknown): T[] => {
        if (Array.isArray(v)) return v as T[];
        const items = (v as { items?: T[]; data?: T[] })?.items ?? (v as { data?: T[] })?.data;
        return Array.isArray(items) ? items : [];
      };
      if (r.status === "fulfilled") setRouters(unwrap<RouterRow>(r.value));
      if (s.status === "fulfilled") setSessions(unwrap<SessionRow>(s.value));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  if (loading) return <ActivityIndicator className="mt-10" />;

  return (
    <View className="flex-1 bg-slate-100">
      <Text className="px-3 pt-3 text-sm font-semibold uppercase text-slate-500">Routers</Text>
      <FlatList
        data={routers}
        keyExtractor={(r) => r.id}
        horizontal
        contentContainerClassName="px-3 py-2 gap-2"
        renderItem={({ item }) => (
          <View className="w-40 rounded-xl bg-white p-3 shadow-sm">
            <Text className="font-semibold" numberOfLines={1}>{item.name}</Text>
            <Text className="text-xs text-slate-500">{item.manufacturer}</Text>
            <Text className={`mt-1 text-xs font-semibold ${item.status === "ONLINE" ? "text-green-600" : "text-red-600"}`}>{item.status}</Text>
          </View>
        )}
        ListEmptyComponent={<Text className="px-3 py-2 text-sm text-slate-400">No routers</Text>}
      />
      <Pressable onPress={load} className="mx-3 mb-2 items-center rounded-lg bg-slate-200 py-2">
        <Text className="text-sm font-medium text-slate-700">Refresh</Text>
      </Pressable>
      <Text className="px-3 text-sm font-semibold uppercase text-slate-500">Active sessions ({sessions.length})</Text>
      <FlatList
        data={sessions}
        keyExtractor={(s) => s.id}
        contentContainerClassName="px-3 py-2"
        renderItem={({ item }) => (
          <View className="mb-2 rounded-xl bg-white p-3 shadow-sm">
            <Text className="font-medium">{item.username}</Text>
            <Text className="text-xs text-slate-500">{item.serviceType ?? "session"}{item.ip ? ` · ${item.ip}` : ""}{item.uptime ? ` · ${item.uptime}` : ""}</Text>
          </View>
        )}
        ListEmptyComponent={<Text className="px-3 py-4 text-sm text-slate-400">No active sessions</Text>}
      />
    </View>
  );
}
