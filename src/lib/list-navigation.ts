export type ReadingRoute = 1 | 2 | "chaos";

const ROUTE_KEY = "tr-story.reading-route";

export function rememberReadingRoute(route: ReadingRoute) {
  try {
    localStorage.setItem(ROUTE_KEY, String(route));
  } catch { /* 저장할 수 없는 경우에도 현재 주소의 선택은 유효하다. */ }
}

export function resolveReadingRoute(search: string): ReadingRoute | undefined {
  const explicit = parseHomeFilters(search).route;
  if (explicit) return explicit;
  try {
    const saved = localStorage.getItem(ROUTE_KEY);
    return saved === "chaos" ? saved : saved === "1" || saved === "2" ? Number(saved) as 1 | 2 : undefined;
  } catch { return undefined; }
}

// 시즌 번호는 시작점만 지정한다. 주소에서 따로 고르지 않았다면 시즌 경계도 이어 읽는다.
export function previewRoute(explicit: ReadingRoute | undefined, saved: ReadingRoute | undefined, hasActivity: boolean) {
  return explicit ?? (hasActivity && saved !== "chaos" ? undefined : saved);
}

export function readingPath(path: string, chaos: boolean) {
  if (!chaos) return path;
  return path + (path.includes("?") ? "&" : "?") + "route=chaos";
}

export interface HomeFilters {
  route?: ReadingRoute;
  page?: "characters";
  character?: string;
  q: string;
  year: string;
  series: string;
  status: "all" | "continue" | "unread" | "bookmark";
  sort: "asc" | "desc";
  view: "series" | "episode";
}

export function parseHomeFilters(search: string): HomeFilters {
  const params = new URLSearchParams(search);
  // 과거에 공유한 도감 주소에 남은 연도, 읽기 상태 등은 인물 검색 조건이 아니다.
  if (params.get("page") === "characters") return {
    page: "characters", character: params.get("character") || undefined, q: params.get("q") ?? "",
    year: "all", series: "all", status: "all", sort: "asc", view: "series",
  };
  const series = params.get("series") || "all";
  const status = params.get("status");
  const season = params.get("season");
  // 이전 홈에서 공유한 묶음도 같은 목록의 정렬과 검색으로 연다.
  const shelf = params.size === 1 ? params.get("shelf") : null;
  return {
    ...(params.get("route") === "chaos" ? { route: "chaos" as const }
      : season === "1" || season === "2" ? { route: Number(season) as 1 | 2 } : {}),
    q: shelf === "chaos" ? "카오스" : params.get("q") ?? "",
    year: params.get("year") || "all",
    series,
    status: status === "continue" || status === "unread" || status === "bookmark" ? status : "all",
    sort: params.get("sort") === "desc" || shelf === "recent" ? "desc" : "asc",
    view: params.get("view") === "episode" || (!params.has("view") && series !== "all") ? "episode" : "series",
  };
}

export function updateHomeFilters(current: HomeFilters, patch: Partial<HomeFilters>): HomeFilters {
  const next = { ...current, ...patch };
  // 탭이나 검색 조건을 바꿔도 이전에 고른 인물이 공유 주소에 되살아나지 않게 한다.
  const changed = current.q !== next.q || current.series !== next.series ||
    current.year !== next.year || current.status !== next.status;
  if (next.page !== "characters" || (changed && !("character" in patch))) {
    next.character = undefined;
  }
  return next;
}

export function homeQuery(filters: HomeFilters): string {
  const params = new URLSearchParams();
  if (filters.page) params.set("page", filters.page);
  if (filters.page === "characters" && filters.character) params.set("character", filters.character);
  if (filters.q) params.set("q", filters.q);
  if (filters.page === "characters") return "?" + params.toString();
  if (filters.route === "chaos") params.set("route", "chaos");
  else if (filters.route) params.set("season", String(filters.route));
  if (filters.year !== "all") params.set("year", filters.year);
  if (filters.series !== "all") params.set("series", filters.series);
  if (filters.status !== "all") params.set("status", filters.status);
  if (filters.sort === "desc" || filters.series !== "all") params.set("sort", filters.sort);
  if (filters.view !== "series" || filters.series !== "all") params.set("view", filters.view);
  const query = params.toString();
  return query ? `?${query}` : "";
}

export function browseTitle(path: string) {
  if (path.startsWith("/me/")) return "내 서재";
  const { q, page, character, route } = parseHomeFilters(new URL(path, "https://local.invalid").search);
  if (q) return `‘${q}’ 검색 결과`;
  if (page === "characters") return character ? `${character} 프로필` : "캐릭터 도감";
  return route === "chaos" ? "카오스 정주행" : "전체 스토리";
}

const RETURN_KEY = "tr-story-list-return";
// 새 탭이나 주소창에서 직접 연 회차에는 이전 탐색의 목록을 연결하지 않는다.
let listOpenedHere = false;
export interface ListReturn { href: string; scrollY: number; visibleCount: number }

export function localListPath(href: string, basePath: string): string | null {
  if (!href.startsWith("/") || href.startsWith("//") || href.includes("\\")) return null;
  const url = new URL(href, "https://local.invalid");
  if (url.origin !== "https://local.invalid") return null;
  const localPath = url.pathname.slice(basePath.length);
  const seriesPath = url.pathname.startsWith(`${basePath}/series/`) && /^\/series\/[^/]+\/$/.test(localPath);
  if (url.pathname !== `${basePath}/` && url.pathname !== `${basePath}/me/` && !seriesPath) return null;
  return `${url.pathname.slice(basePath.length)}${url.search}`;
}

// 회차를 열어도 그 이전 작품 탐색 위치는 유지한다.
const BROWSE_KEY = "tr-story-browse-return";

export function readListReturn(browse = false): ListReturn | null {
  try {
    const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (!listOpenedHere && navigation?.type === "navigate") return null;
    const value = JSON.parse(sessionStorage.getItem(browse ? BROWSE_KEY : RETURN_KEY) ?? "null");
    if (!value || typeof value.href !== "string" ||
      !localListPath(value.href, process.env.NEXT_PUBLIC_BASE_PATH ?? "") ||
      !Number.isFinite(value.scrollY) || !Number.isFinite(value.visibleCount)) return null;
    return value;
  } catch { return null; }
}

export function rememberList(visibleCount = 12) {
  try {
    listOpenedHere = true;
    const saved = JSON.stringify({
      href: window.location.pathname + window.location.search,
      scrollY: window.scrollY,
      visibleCount,
    });
    sessionStorage.setItem(RETURN_KEY, saved);
    const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
    if (window.location.pathname === base + "/" || window.location.pathname === base + "/me/") {
      sessionStorage.setItem(BROWSE_KEY, saved);
    }
  } catch { /* Reading remains available when storage is disabled. */ }
}
