import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatNumber(n: number): string {
  if (n >= 1_000_000) return ***REMOVED***${(n / 1_000_000).toFixed(1)}M***REMOVED***;
  if (n >= 1_000) return ***REMOVED***${(n / 1_000).toFixed(1)}K***REMOVED***;
  return ***REMOVED***${n}***REMOVED***;
}

export function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return ***REMOVED***${mins}m ago***REMOVED***;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return ***REMOVED***${hrs}h ago***REMOVED***;
  const days = Math.floor(hrs / 24);
  return ***REMOVED***${days}d ago***REMOVED***;
}
