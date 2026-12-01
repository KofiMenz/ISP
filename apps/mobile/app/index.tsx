import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from "react-native";
import { useRouter } from "expo-router";
import { api, setToken } from "../src/api";

export default function LoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true); setError(null);
    try {
      const res = await api.login(email.trim(), password);
      setToken(res.accessToken);
      router.replace("/dashboard");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Login failed");
    } finally { setBusy(false); }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} className="flex-1 justify-center bg-slate-100 px-6">
      <View className="rounded-2xl bg-white p-6 shadow">
        <Text className="mb-1 text-2xl font-bold text-slate-900">MindsEYE ISP Billing</Text>
        <Text className="mb-6 text-sm text-slate-500">Staff & admin sign in</Text>
        <TextInput className="mb-3 rounded-lg border border-slate-300 px-3 py-3" placeholder="Email" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} />
        <TextInput className="mb-3 rounded-lg border border-slate-300 px-3 py-3" placeholder="Password" secureTextEntry value={password} onChangeText={setPassword} />
        {error ? <Text className="mb-3 text-sm text-red-600">{error}</Text> : null}
        <Pressable onPress={submit} disabled={busy || !email || !password} className="items-center rounded-lg bg-teal-600 py-3">
          {busy ? <ActivityIndicator color="#fff" /> : <Text className="font-semibold text-white">Sign in</Text>}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
