import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const huf = (n: number | null | undefined) =>
  new Intl.NumberFormat("hu-HU", { style: "currency", currency: "HUF", maximumFractionDigits: 0 }).format(n || 0);

/** Helyi dátum YYYY-MM-DD formában (Europe/Budapest). */
export function todayStr(tz = "Europe/Budapest") {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function dayDiff(d: string | null | undefined): number | null {
  if (!d) return null;
  const a = new Date(d + "T12:00:00Z").getTime();
  const b = new Date(todayStr() + "T12:00:00Z").getTime();
  return Math.round((a - b) / 864e5);
}

export function relDeadline(d: string | null | undefined) {
  const n = dayDiff(d);
  if (n === null) return "";
  if (n === 0) return "ma";
  if (n === 1) return "holnap";
  if (n > 1) return `${n} nap múlva`;
  if (n === -1) return "tegnap lejárt";
  return `${-n} napja lejárt`;
}

export function fmtSize(b?: number | null) {
  if (!b) return "";
  return b > 1048576 ? (b / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB";
}

export function initials(name: string) {
  return (name.split(/\s+/).map((w) => w[0] || "").join("").slice(0, 2) || "?").toUpperCase();
}

export function stripHtml(html: string) {
  return html.replace(/<(br|\/p|\/li|\/h[23])\s*\/?>/gi, " ").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
}
