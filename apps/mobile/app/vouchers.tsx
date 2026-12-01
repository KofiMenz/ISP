import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Pressable, Text, TextInput, View } from "react-native";
import { api } from "../src/api";

interface Voucher {
  id: string; code?: string; status: string; package?: { name?: string } | null;
  price?: number | null; redeemedAt?: string | null;
}

export default function Vouchers() {
  const [items, setItems] = useState<Voucher[]>([]);
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try { setItems((await api.vouchers()).items as Voucher[]); }
    catch { /* list is best-effort */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function redeem() {
    if (!code.trim()) return;
    setBusy(true);
    try {
      const res = await api.redeemVoucher(code.trim());
      Alert.alert("Voucher redeemed", JSON.stringify(res).slice(0, 300));
      setCode("");
      void load();
    } catch (e) {
      Alert.alert("Redeem failed", e instanceof Error ? e.message : "Unknown error");
    } finally { setBusy(false); }
  }

  return (
    <View className="flex-1 bg-slate-100">
      <View className="m-3 rounded-xl bg-white p-3 shadow-sm">
        <Text className="mb-2 text-sm font-semibold text-slate-700">Redeem voucher</Text>
        <View className="flex-row gap-2">
          <TextInput className="flex-1 rounded-lg border border-slate-300 px-3 py-2" placeholder="XXXX-XXXX-XXXX" autoCapitalize="characters" value={code} onChangeText={setCode} />
          <Pressable onPress={redeem} disabled={busy || code.length < 4} className="items-center justify-center rounded-lg bg-teal-600 px-4">
            <Text className="font-semibold text-white">{busy ? "…" : "Redeem"}</Text>
          </Pressable>
        </View>
      </View>
      {loading ? <ActivityIndicator className="mt-6" /> : (
        <FlatList
          data={items}
          keyExtractor={(v) => v.id}
          contentContainerClassName="px-3 pb-6"
          renderItem={({ item }) => (
            <View className="mb-2 rounded-xl bg-white p-3 shadow-sm">
              <View className="flex-row items-center justify-between">
                <Text className="font-mono text-sm font-semibold">{item.code ?? item.id.slice(-8)}</Text>
                <Text className="rounded bg-slate-100 px-2 py-0.5 text-xs">{item.status}</Text>
              </View>
              <Text className="mt-1 text-xs text-slate-500">{item.package?.name ?? "—"}{item.price != null ? ` · GHS ${item.price}` : ""}</Text>
            </View>
          )}
          ListEmptyComponent={<Text className="mt-8 text-center text-slate-400">No vouchers</Text>}
        />
      )}
    </View>
  );
}
