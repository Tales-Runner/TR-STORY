export function formatDate(yyyymmdd: string): string {
  if (!yyyymmdd || yyyymmdd.length < 8) return yyyymmdd;
  const y = yyyymmdd.slice(0, 4);
  const m = yyyymmdd.slice(4, 6);
  const d = yyyymmdd.slice(6, 8);
  return `${y}.${m}.${d}`;
}

export function daysAgo(iso: string, now = Date.now()): number {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return 0;
  return Math.floor((now - t) / 86400000);
}

/** "오늘" / "3일 전" / "2달 전" 표기. iso 가 미래면 "오늘". */
export function relativeDays(iso: string, now = Date.now()): string {
  const d = daysAgo(iso, now);
  if (d <= 0) return "오늘";
  if (d < 30) return `${d}일 전`;
  if (d < 365) return `${Math.floor(d / 30)}달 전`;
  return `${Math.floor(d / 365)}년 전`;
}

/** "2026-05-25" 형식. */
export function formatISODate(iso: string): string {
  const t = new Date(iso);
  if (!Number.isFinite(t.getTime())) return iso;
  // The archive uses Korean dates, independent of build/browser time zone.
  return new Date(t.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function parseHashTags(s: string): string[] {
  return s
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}

export function youtubeId(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const { protocol, hostname, pathname, searchParams } = new URL(url);
    if (protocol !== "https:") return null;
    const host = hostname.replace(/^www\./, "");
    let id: string | null = null;
    if (host === "youtu.be") id = pathname.slice(1);
    if (host === "youtube.com" || host === "m.youtube.com") {
      id = pathname === "/watch" ? searchParams.get("v") : pathname.match(/^\/(?:embed|shorts)\/([^/]+)$/)?.[1] ?? null;
    }
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

const ALLOWED_IMAGE_HOSTS = ["trimage.rhaon.co.kr", "rhaon.co.kr"];

export function isSafeImageUrl(url: string | null): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      ALLOWED_IMAGE_HOSTS.some(
        (h) => parsed.hostname === h || parsed.hostname.endsWith(`.${h}`)
      )
    );
  } catch {
    return false;
  }
}
