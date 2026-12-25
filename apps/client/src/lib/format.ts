import { getLocale, translate } from "../i18n/core";

export function timeAgo(ts: number): string {
  const diff = Math.max(0, Date.now() - ts);
  const minute = 60000;
  const hour = 3600000;
  const day = 86400000;
  const locale = getLocale();
  if (diff < minute) return translate(locale, "time.justNow");
  if (diff < hour) return translate(locale, "time.minutesAgo", { n: Math.floor(diff / minute) });
  if (diff < day) return translate(locale, "time.hoursAgo", { n: Math.floor(diff / hour) });
  if (diff < day * 30) return translate(locale, "time.daysAgo", { n: Math.floor(diff / day) });
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function formatDateTime(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function formatDateCN(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())}`;
}
