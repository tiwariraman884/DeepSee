"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Map,
  AlertTriangle,
  Fish,
  Brain,
  Bot,
  Radio,
  FileBarChart,
  Sparkles,
  Settings,
  Info,
  User,
  Cpu,
  Activity,
  Gauge,
  Database,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { UserProfileCard } from "@/components/profile/UserProfileCard";

const navGroups = [
  {
    title: "Operations",
    items: [
      { href: "/dashboard", label: "Command Center", icon: LayoutDashboard },
      { href: "/map", label: "Ocean Monitor", icon: Map },
      { href: "/sensors", label: "Sensor Network", icon: Gauge },
      { href: "/alerts", label: "Incidents & Alerts", icon: AlertTriangle },
      { href: "/drones", label: "Missions & Fleet", icon: Radio },
      { href: "/reports", label: "Reports", icon: FileBarChart },
    ],
  },
  {
    title: "Data & Intelligence",
    items: [
      { href: "/scientific-data", label: "Scientific & Replay", icon: Database },
      { href: "/ai-center", label: "AI Center", icon: Cpu },
      { href: "/pollution", label: "Pollution", icon: AlertTriangle },
      { href: "/species", label: "Biodiversity", icon: Fish },
      { href: "/risk", label: "Risk Engine", icon: Brain },
      { href: "/system-intelligence", label: "ML & Intelligence", icon: Activity },
      { href: "/assistant", label: "AI Assistant", icon: Bot },
    ],
  },
  {
    title: "System",
    items: [
      { href: "/admin", label: "Admin & Outbox", icon: ShieldCheck },
      { href: "/innovation", label: "Innovation", icon: Sparkles },
      { href: "/profile", label: "Profile", icon: User },
      { href: "/settings", label: "Settings", icon: Settings },
      { href: "/about", label: "About", icon: Info },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="hidden md:flex w-[72px] shrink-0 flex-col border-r border-ocean-500/10 bg-abyss-950/60 backdrop-blur lg:w-64">
      <div className="flex items-center gap-2 px-3 py-5 lg:px-5">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl overflow-hidden bg-abyss-900/80 border border-ocean-500/20">
          {/* Decorative: the brand name is rendered directly below/beside it. */}
          <Image
            src="/logo-icon.png"
            alt=""
            aria-hidden="true"
            width={36}
            height={36}
            className="object-contain"
          />
        </div>
        <div className="hidden lg:block">
          <p className="text-sm font-bold text-white leading-tight">
            DeepSea Guardian
          </p>
          <p className="text-[10px] uppercase tracking-widest text-ocean-300/60">
            Mission Control
          </p>
        </div>
      </div>
      <nav aria-label="Primary" className="flex-1 space-y-4 overflow-y-auto px-2 py-2 lg:px-3">
        {navGroups.map((group) => (
          <div key={group.title} className="space-y-1">
            <p className="hidden px-3 text-[10px] font-semibold uppercase tracking-wider text-ocean-300/50 lg:block">
              {group.title}
            </p>
            {group.items.map((item) => {
              const active =
                pathname === item.href || pathname.startsWith(item.href ***REMOVED*** "/");
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={item.label}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors md:justify-center lg:justify-start",
                    active
                      ? "bg-ocean-500/15 text-ocean-200"
                      : "text-ocean-200/70 hover:bg-ocean-500/5 hover:text-ocean-100"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="hidden lg:inline">{item.label}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>
      <div className="hidden p-4 lg:block">
        <div className="rounded-xl bg-ocean-500/10 p-3 text-xs text-ocean-200/80">
          <p className="font-semibold text-ocean-100">Software Simulation</p>
          <p className="mt-1">PostgreSQL ***REMOVED*** SSE telemetry</p>
        </div>
      </div>
      <UserProfileCard />
    </aside>
  );
}
