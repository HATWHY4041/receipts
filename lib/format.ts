export function usd(n: number | null | undefined) {
  if (n == null) return "—";
  if (n === 0) return "$0";
  if (n >= 1000) return "$" + n.toLocaleString("en-US", { maximumFractionDigits: 0 });
  if (n >= 1) return "$" + n.toFixed(2);
  if (n >= 0.01) return "$" + n.toFixed(4);
  return "$" + n.toPrecision(3);
}
export function compact(n: number | null | undefined) {
  if (n == null) return "—";
  return "$" + Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}
export function pct(n: number | null | undefined) {
  if (n == null) return "—";
  const s = Math.abs(n) >= 100 ? n.toFixed(0) : n.toFixed(1);
  return (n > 0 ? "+" : "") + s + "%";
}
export function short(a: string, n = 4) {
  return a.length > 2 * n + 2 ? `${a.slice(0, n)}…${a.slice(-n)}` : a;
}
export function ago(ts: number) {
  const s = Math.max(1, Math.floor(Date.now() / 1000 - ts));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
export function stamp(ts: number) {
  return new Date(ts * 1000).toISOString().replace("T", " ").slice(0, 16) + " UTC";
}
export function amount(n: number | null | undefined) {
  if (n == null) return "—";
  if (Math.abs(n) < 1e-9) return "0";
  return Intl.NumberFormat("en-US", { notation: Math.abs(n) >= 1e6 ? "compact" : "standard", maximumFractionDigits: 2 }).format(n);
}
export function ngn(n: number | null | undefined) {
  if (n == null) return "—";
  if (n >= 1) return "₦" + n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return "₦" + n.toPrecision(3);
}
