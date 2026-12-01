import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, FlatList, Text, TextInput, View } from "react-native";
import { api } from "../src/api";

interface Customer {
  id: string; customerCode: string; fullName: string; phone: string;
  status: string; category?: string;
}

export default function Customers() {
  const [items, setItems] = useState<Customer[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (q?: string) => {
    setLoading(true);
    try {
      const res = await api.customers(q);
      setItems(res.items as Customer[]);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return (
    <View className="flex-1 bg-slate-100">
      <TextInput
        className="m-3 rounded-lg border border-slate-300 bg-white px-3 py-2"
        placeholder="Search name, phone, code…"
        value={search}
        onChangeText={setSearch}
        onSubmitEditing={() => load(search)}
        returnKeyType="search"
      />
      {error ? <Text className="px-3 text-sm text-red-600">{error}</Text> : null}
      {loading ? <ActivityIndicator className="mt-6" /> : (
        <FlatList
          data={items}
          keyExtractor={(c) => c.id}
          contentContainerClassName="px-3 pb-6"
          renderItem={({ item }) => (
            <View className="mb-2 rounded-xl bg-white p-3 shadow-sm">
              <View className="flex-row items-center justify-between">
                <Text className="font-semibold text-slate-900">{item.fullName}</Text>
                <Text className={`rounded px-2 py-0.5 text-xs ${item.status === "ACTIVE" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>{item.status}</Text>
              </View>
              <Text className="mt-1 text-xs text-slate-500">{item.customerCode} · {item.phone}</Text>
            </View>
          )}
          ListEmptyComponent={<Text className="mt-8 text-center text-slate-400">No customers found</Text>}
        />
      )}
    </View>
  );
}
