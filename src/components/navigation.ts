import {
  Activity,
  ArrowLeftRight,
  Bell,
  CalendarDays,
  LayoutDashboard,
  Package,
  Sparkles,
  Truck,
  type LucideIcon,
} from "lucide-react";
import type { AppView } from "@/hooks/use-medipulse";

export const navigation: Array<{ id: AppView; label: string; icon: LucideIcon }> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "inventory", label: "Medicine inventory", icon: Package },
  { id: "alerts", label: "Early warnings", icon: Bell },
  { id: "redistribution", label: "Redistribution", icon: ArrowLeftRight },
  { id: "forecast", label: "Demand forecast", icon: Activity },
  { id: "expiry", label: "Expiry", icon: CalendarDays },
  { id: "procurement", label: "Procurement", icon: Truck },
  { id: "assistant", label: "Pulse assistant", icon: Sparkles },
];
