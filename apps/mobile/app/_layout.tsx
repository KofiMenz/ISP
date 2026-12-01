import "../global.css";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";

export default function RootLayout() {
  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerStyle: { backgroundColor: "#0f2a43" }, headerTintColor: "#fff" }}>
        <Stack.Screen name="index" options={{ title: "MindsEYE ISP", headerShown: false }} />
        <Stack.Screen name="dashboard" options={{ title: "Dashboard" }} />
        <Stack.Screen name="customers" options={{ title: "Customers" }} />
        <Stack.Screen name="vouchers" options={{ title: "Vouchers" }} />
        <Stack.Screen name="network" options={{ title: "Network" }} />
      </Stack>
    </>
  );
}
