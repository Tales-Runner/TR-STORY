import { describe, expect, it, vi } from "vitest";
import { browseTitle, homeQuery, localListPath, parseHomeFilters, readListReturn, rememberList, updateHomeFilters } from "./list-navigation";
import { formatISODate, relativeDays } from "./format";
import { validPosition } from "./reading-position";

describe("reading navigation", () => {
  it("round trips a filtered episode list through a shared URL", () => {
    const filters = { q: "0화 & 다음", year: "2025년", series: "테일즈 아틀리에",
      status: "bookmark", sort: "desc", view: "episode" } as const;
    expect(parseHomeFilters(homeQuery(filters))).toEqual(filters);
    expect(parseHomeFilters("?series=테일즈%20아틀리에")).toMatchObject({ sort: "asc", view: "episode" });
    expect(parseHomeFilters("?status=bad&view=bad")).toMatchObject({ status: "all", view: "series" });
  });
  it("keeps the current tab and sort when narrowing by series", () => {
    for (const view of ["series", "episode"] as const) {
      for (const sort of ["asc", "desc"] as const) {
        const filters = { ...parseHomeFilters("?q=카오스"), series: "카오스 제로", view, sort };
        expect(parseHomeFilters(homeQuery(filters))).toEqual(filters);
      }
    }
  });
  it("도감과 프로필을 작품 탐색과 구분한다", () => {
    expect(browseTitle("/?page=characters&view=episode")).toBe("캐릭터 도감");
    expect(browseTitle("/?page=characters&character=닥터헬")).toBe("닥터헬 프로필");
    expect(browseTitle("/?q=카오스?")).toBe("‘카오스?’ 검색 결과");
    expect(browseTitle("/me/")).toBe("내 서재");
    expect(browseTitle("/")).toBe("전체 스토리");
  });
  it("도감 주소에서는 인물과 검색어만 유지한다", () => {
    const legacy = parseHomeFilters("?page=characters&character=라라&year=2025년&view=episode&status=bookmark&series=DashJump");
    expect(legacy).toEqual(parseHomeFilters("?page=characters&character=라라"));
    const stories = parseHomeFilters("?view=episode&series=DashJump&status=continue&sort=desc");
    const link = homeQuery(updateHomeFilters(stories, { page: "characters", q: "라라" }));
    expect(decodeURIComponent(link)).toBe("?page=characters&q=라라");
  });
  it("작품 목록의 주소와 읽던 위치를 기억하고 다른 목록에서 갱신한다", () => {
    const storage = new Map<string, string>();
    const location = { pathname: (process.env.NEXT_PUBLIC_BASE_PATH ?? "") + "/", search: "?q=라라" };
    vi.stubGlobal("window", { location, scrollY: 375 });
    vi.stubGlobal("sessionStorage", { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) });
    try {
      rememberList(12);
      for (const browse of [true, false]) {
        expect(readListReturn(browse)).toMatchObject({
          href: location.pathname + location.search, scrollY: 375, visibleCount: 12,
        });
      }
      location.search = "?view=episode";
      rememberList(24);
      expect(readListReturn(true)).toEqual({ href: location.pathname + location.search, scrollY: 375, visibleCount: 24 });
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("탭과 검색 조건이 바뀌면 이전 인물이 공유 주소에 남지 않고 정렬은 선택을 유지한다", () => {
    const picked = parseHomeFilters("?page=characters&character=자브&view=episode");
    const episodes = updateHomeFilters(picked, { page: undefined });
    const query = updateHomeFilters(episodes, { q: "세라피스" });
    const profile = updateHomeFilters(query, { page: "characters" });
    expect(parseHomeFilters(homeQuery(profile))).toMatchObject({ q: "세라피스", character: undefined });
    expect(updateHomeFilters(picked, { q: "아슈" }).character).toBeUndefined();
    expect(updateHomeFilters(picked, { year: "2007년" }).character).toBeUndefined();
    expect(updateHomeFilters(picked, { sort: "desc" }).character).toBe("자브");
    expect(updateHomeFilters(picked, { q: "아슈", character: "닥터헬" }).character).toBe("닥터헬");
  });
  it("only accepts local home and library return destinations", () => {
    expect(localListPath("/TR-STORY/?series=a", "/TR-STORY")).toBe("/?series=a");
    expect(localListPath("/TR-STORY/me/", "/TR-STORY")).toBe("/me/");
    for (const href of ["//evil.test/", "/\\evil.test/", "/\\[", "https://evil.test/", "/TR-STORY/stories/1/", "/other/"]) {
      expect(localListPath(href, "/TR-STORY")).toBeNull();
    }
  });
  it("formats the Korean calendar date consistently around midnight", () => {
    expect(formatISODate("2026-10-23T15:18:04.658Z")).toBe("2026-10-24");
    expect(formatISODate("2026-12-31T15:00:00Z")).toBe("2027-01-01");
    expect(formatISODate("invalid")).toBe("invalid");
    expect(relativeDays("2026-10-23T15:00:00Z", Date.parse("2026-10-25T15:00:00Z"))).toBe("2일 전");
  });
  it("rejects corrupt and out-of-range stored panel positions", () => {
    expect(validPosition({ panel: 2, offset: 0.85 }, 3)).toBe(true);
    for (const position of [undefined, { panel: 3, offset: 0 }, { panel: -1, offset: 0 }, { panel: 0, offset: NaN }, { panel: 0, offset: 2 }]) {
      expect(validPosition(position, 3)).toBe(false);
    }
  });
});
