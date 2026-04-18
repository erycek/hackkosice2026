import { format, formatDistanceToNowStrict, parseISO } from "date-fns";

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(parseISO(iso), "MMM d, yyyy");
  } catch {
    return iso;
  }
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return format(parseISO(iso), "MMM d · HH:mm");
  } catch {
    return iso;
  }
}

export function fmtRelative(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return `${formatDistanceToNowStrict(parseISO(iso))} ago`;
  } catch {
    return iso;
  }
}

export function initials(name: string | null | undefined): string {
  if (!name) return "·";
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() ?? "").join("") || "·";
}

export function sprintProgress(
  startsAt: string,
  endsAt: string,
  now: Date = new Date(),
): number {
  try {
    const s = parseISO(startsAt).getTime();
    const e = parseISO(endsAt).getTime();
    if (e <= s) return 0;
    const p = (now.getTime() - s) / (e - s);
    return Math.max(0, Math.min(1, p));
  } catch {
    return 0;
  }
}
