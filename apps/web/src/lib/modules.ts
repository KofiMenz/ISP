import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Users,
  Wifi,
  Network,
  Package,
  Ticket,
  Receipt,
  Wallet,
  Store,
  Bell,
  BarChart3,
  UserCog,
  Settings,
  LifeBuoy,
} from "lucide-react";

export interface ModuleNavItem {
  slug: string;
  label: string;
  icon: LucideIcon;
  phase: number; // phase in which full functionality lands
}

export const MODULES: ModuleNavItem[] = [
  { slug: "dashboard", label: "Dashboard", icon: LayoutDashboard, phase: 1 },
  { slug: "customers", label: "Customers", icon: Users, phase: 3 },
  { slug: "hotspot", label: "Hotspot", icon: Wifi, phase: 6 },
  { slug: "pppoe", label: "PPPoE", icon: Network, phase: 6 },
  { slug: "routers", label: "Routers", icon: Network, phase: 6 },
  { slug: "packages", label: "Packages", icon: Package, phase: 4 },
  { slug: "vouchers", label: "Vouchers", icon: Ticket, phase: 5 },
  { slug: "billing", label: "Billing & Invoices", icon: Receipt, phase: 8 },
  { slug: "payments", label: "Payments", icon: Wallet, phase: 8 },
  { slug: "agents", label: "Agents & Resellers", icon: Store, phase: 10 },
  { slug: "notifications", label: "Notifications", icon: Bell, phase: 11 },
  { slug: "reports", label: "Reports", icon: BarChart3, phase: 12 },
  { slug: "staff", label: "Staff", icon: UserCog, phase: 2 },
  { slug: "support", label: "Support", icon: LifeBuoy, phase: 9 },
  { slug: "settings", label: "Settings", icon: Settings, phase: 1 },
];
