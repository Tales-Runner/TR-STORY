import snapshot from "../data/stories.json";
import { getSeriesPages } from "./series-pages";
import { SERIES_CATALOG, getStorySeries } from "./series";
import { describe, expect, it } from "vitest";
import type { StoryEntry } from "./db";
import {
  filterStories,
  getContinueReading,
  getReadTimeline,
  getSeriesCards,
  getSeriesProgress,
  getSeriesReadingAction,
  getStoryNavigation,
  getTimedStories,
  groupVisibleStories,
  mapStoriesById,
} from "./story-selectors";
import type { StoryDetail, StoryListItem } from "./types";

function story(overrides: Partial<StoryListItem> = {}): StoryListItem {
  return {
    id: 1,
    subject: "기본 회차",
    category: 1,
    openDt: "20260101",
    openYear: "2026",
    hashTagSubject: "웹툰,라라",
    thumbnail: "https://trimage.rhaon.co.kr/a.jpg",
    hasImages: true,
    ...overrides,
  };
}

function detail(overrides: Partial<StoryDetail> = {}): StoryDetail {
  const base = story(overrides);
  return {
    ...base,
    images: [],
    ...overrides,
  };
}

describe("story selectors", () => {
  const stories = [
    story({
      id: 1,
      subject: "라라 첫 번째",
      openDt: "20240101",
      openYear: "2024",
      hashTagSubject: "웹툰,라라",
    }),
    story({
      id: 2,
      subject: "라라 두 번째",
      openDt: "20250101",
      openYear: "2025",
      hashTagSubject: "웹툰,라라",
    }),
    story({
      id: 3,
      subject: "언더월드",
      openDt: "20250201",
      openYear: "2025",
      hashTagSubject: "웹툰,언더월드",
    }),
    story({
      id: 4,
      subject: "공식 전용",
      openDt: "20250301",
      openYear: "2025",
      hashTagSubject: "웹툰,라라",
      hasImages: false,
    }),
  ];

  it("filters by year, series, query, unread, continuation and bookmark state", () => {
    const readIds = new Set([2]);
    const bookmarkIds = new Set([3]);
    const progress = new Map([
      [1, 0.4],
      [2, 0.5],
      [3, 0.6],
    ]);

    expect(
      filterStories({
        stories,
        yearFilter: "2025",
        seriesFilter: "라라의 이야기",
        query: "두 번째",
        unreadOnly: false,
        continueOnly: false,
        bookmarkOnly: false,
        ready: true,
        readIds,
        bookmarkIds,
        progress,
      }).map((s) => s.id)
    ).toEqual([2]);

    expect(
      filterStories({
        stories,
        yearFilter: "all",
        seriesFilter: "all",
        query: "",
        unreadOnly: true,
        continueOnly: false,
        bookmarkOnly: false,
        ready: true,
        readIds,
        bookmarkIds,
        progress,
      }).map((s) => s.id)
    ).toEqual([1, 3, 4]);

    expect(
      filterStories({
        stories,
        yearFilter: "all",
        seriesFilter: "all",
        query: "",
        unreadOnly: false,
        continueOnly: true,
        bookmarkOnly: false,
        ready: true,
        readIds,
        bookmarkIds,
        progress,
      }).map((s) => s.id)
    ).toEqual([1, 3]);

    expect(
      filterStories({
        stories,
        yearFilter: "all",
        seriesFilter: "all",
        query: "",
        unreadOnly: false,
        continueOnly: false,
        bookmarkOnly: true,
        ready: true,
        readIds,
        bookmarkIds,
        progress,
      }).map((s) => s.id)
    ).toEqual([3]);
  });

  it("keeps unfinished episodes and orders by the last reading time", () => {
    const progress = new Map([
      [1, 0.4],
      [2, 0.9],
      [3, 0.01],
      [4, 1],
    ]);

    const recent = new Map([[1, 200], [2, 100]]);
    expect(getContinueReading(stories, progress, recent, 4, new Set()).map((s) => s.id))
      .toEqual([1, 2]);
  });

  it("starts with the first playable episode and skips official-only entries", () => {
    const official = story({ id: 10, hasImages: false });
    const first = story({ id: 11 });
    const officialInterlude = story({ id: 12, hasImages: false });
    const next = story({ id: 13 });
    const ordered = [official, first, officialInterlude, next];

    expect(getSeriesReadingAction(ordered, new Set(), new Map(), new Map()))
      .toEqual({ kind: "first", story: first });
    expect(getSeriesReadingAction(ordered, new Set([11]), new Map(), new Map()))
      .toEqual({ kind: "next", story: next });
    expect(getSeriesReadingAction([official], new Set(), new Map(), new Map())).toBeNull();
  });

  it("uses the latest reading activity to choose between continuing and moving forward", () => {
    const first = story({ id: 21 });
    const second = story({ id: 22 });
    const third = story({ id: 23 });
    const ordered = [first, second, third];
    const read = new Set([22]);
    const progress = new Map([[21, 0.42], [22, 0.7]]);

    expect(getSeriesReadingAction(ordered, read, progress, new Map([[21, 200], [22, 100]])))
      .toEqual({ kind: "resume", story: first });
    expect(getSeriesReadingAction(ordered, read, progress, new Map([[21, 100], [22, 200]])))
      .toEqual({ kind: "next", story: third });
    expect(getSeriesReadingAction(ordered, new Set([21, 22, 23]), progress, new Map()))
      .toEqual({ kind: "first", story: first });
  });

  it("builds series cards and progress from shared series definitions", () => {
    const readIds = new Set([1, 3]);
    const cards = getSeriesCards({
      filtered: stories,
      series: getStorySeries(stories),
      readIds,
      sort: "desc",
    });

    expect(cards.map((c) => [c.label, c.count, c.readCount])).toEqual([
      ["라라의 이야기", 3, 1],
      ["언더월드", 1, 1],
    ]);
    expect(getSeriesProgress(stories, readIds)).toEqual([
      { label: "언더월드", total: 1, read: 1, percent: 100 },
      { label: "라라의 이야기", total: 3, read: 1, percent: 33 },
    ]);
  });

  it("series card counts read/total series-wide, not just within the filtered view", () => {
    const readIds = new Set([1, 3]); // 라라 id1 · 언더월드 id3 읽음
    // 필터로 라라 시리즈 중 "안 읽은" 회차 하나(id 2)만 남긴 상황
    const filtered = stories.filter((s) => s.id === 2);
    const cards = getSeriesCards({
      filtered,
      series: getStorySeries(stories),
      readIds,
      sort: "desc",
    });
    const lara = cards.find((c) => c.label === "라라의 이야기");
    expect(lara?.count).toBe(1); // 화면에 보이는 건 1편
    expect(lara?.totalCount).toBe(3); // 시리즈 전체는 3편
    expect(lara?.readCount).toBe(1); // 전역 읽음 1편 (filtered 스코프였다면 0)
  });

  it("groups visible stories using the selected sort direction", () => {
    const newestFirst = [stories[3], stories[2], stories[1], stories[0]];

    expect(groupVisibleStories(newestFirst, "desc", 2)).toEqual([
      { label: "2025", items: [stories[3], stories[2]] },
    ]);
    expect(groupVisibleStories(newestFirst, "asc", 2)).toEqual([
      { label: "2024", items: [stories[0]] },
      { label: "2025", items: [stories[1]] },
    ]);
  });

  it("derives personal-library timelines from raw IndexedDB entries", () => {
    const storyById = mapStoriesById(stories);
    const entries: StoryEntry[] = [
      { id: 1, readAt: Date.UTC(2026, 0, 2, 12), bookmarkedAt: 10 },
      { id: 2, readAt: Date.UTC(2026, 0, 2, 13), favoritedAt: 20 },
      { id: 999, readAt: Date.UTC(2026, 0, 1, 13), bookmarkedAt: 30 },
    ];

    expect(getTimedStories(entries, storyById, "bookmarkedAt")).toEqual([
      { story: stories[0], at: 10 },
    ]);
    expect(getTimedStories(entries, storyById, "favoritedAt")).toEqual([
      { story: stories[1], at: 20 },
    ]);
    expect(getReadTimeline(entries, storyById)).toEqual([
      {
        date: "2026.01.02",
        items: [
          { story: stories[1], at: Date.UTC(2026, 0, 2, 13) },
          { story: stories[0], at: Date.UTC(2026, 0, 2, 12) },
        ],
      },
    ]);
  });

  it("prefers same-series navigation and excludes official-only siblings", () => {
    const { siblings, yearLabel } = getStoryNavigation(
      detail({
        id: 1,
        subject: "라라 첫 번째",
        openDt: "20240101",
        openYear: "2024",
        hashTagSubject: "웹툰,라라",
      }),
      stories
    );

    expect(yearLabel).toBe("라라의 이야기");
    expect(siblings.map((s) => s.id)).toEqual([1, 2]);
  });
});

describe("시리즈 ID와 대표 회차", () => {
  const stories = snapshot.map((story) => ({ ...story, hasImages: story.images.length > 0 }));
  const series = getStorySeries(stories);
  const readIds = new Set<number>();

  it("현재 모든 시리즈에 고유 ID가 있고 지정한 회차가 실제로 그 작품에 속한다", () => {
    expect(new Set(SERIES_CATALOG.map((item) => item.id)).size).toBe(SERIES_CATALOG.length);
    expect(series.map((group) => group.id).sort()).toEqual(SERIES_CATALOG.map((item) => item.id).sort());
    for (const group of series) {
      const pinned = SERIES_CATALOG.find((item) => item.id === group.id);
      expect(group.representative.id).toBe(pinned?.representativeId);
      expect(group.representative.thumbnail).toBeTruthy();
      for (const episode of group.episodes) {
        const cards = getSeriesCards({ series, filtered: [episode], readIds, sort: "asc" });
        expect(cards).toHaveLength(1);
        expect(cards[0]).toMatchObject({
          id: group.id, representative: group.representative, count: 1, totalCount: group.episodes.length,
        });
      }
    }
  });

  it("새 회차만 검색해도 DashJump의 표지는 259번으로 유지된다", () => {
    const pinned = stories.find((story) => story.id === 259)!;
    const newEpisode = { ...pinned, id: 99999, openDt: "2099-12-31", thumbnail: "new.jpg" };
    const series = getStorySeries([newEpisode, ...stories]);
    const [card] = getSeriesCards({ series, filtered: [newEpisode], readIds, sort: "desc" });
    expect(card.id).toBe("DashJump");
    expect(card.representative.id).toBe(259);
    expect(card.representative.thumbnail).toBe(pinned.thumbnail);
  });
});

describe("공개된 작품의 회차 순서와 검색", () => {
  const order: Record<string, number[]> = {
    "테일즈 아틀리에": [260, 261, 262, 263, 265],
    DashJump: [257, 258, 259],
    "라스트 카오스": [242, 243, 244, 245, 246, 247, 248, 249, 250, 251, 252, 253, 254, 255, 256],
    "데저트 킹덤": [60, 59, 58, 57, 56, 69],
    도화연가: [65, 64, 63, 62, 61],
    "바우나비 아일랜드": [74, 73, 72, 71, 67, 66],
    차원관리국: [84, 81, 78, 77, 76, 75],
    저승컴퍼니: [92, 91, 90, 89, 88, 87, 86, 85],
    이클립스: [106, 105, 104, 103, 102, 101, 100, 99, 98, 97, 96, 95, 94, 93],
    "감정의 제도": [118, 117, 116, 115, 114, 113, 112, 111, 110, 109, 108, 107],
    "테일즈 드림": [142, 141, 140, 139, 138, 137, 136, 135, 134, 133, 132, 131, 130, 129, 128, 127, 126, 125, 124, 123, 122, 121, 120, 119],
    언더월드: [154, 153, 152, 151, 150, 149, 148, 147, 146, 145, 144, 143],
    "테일즈 시크릿": [160, 159, 158, 157, 156, 155],
    "체이서, 그 후 이야기": [161],
    이매망량: [167, 166, 165, 164, 163, 162],
    "테일즈 프론티어": [172, 171, 170, 169, 168],
    "하랑의 이야기": [174],
    "라라의 이야기": [177, 176, 173],
    "라라in 테일즈 아카데미": [179, 178, 175],
    "카오스 제로": [186, 185, 184, 183, 182],
    "시즌1 에필로그": [181, 180],
    테런어드벤처: [196, 195, 194, 193, 192, 191],
    "카오스 어둠의 날개": [200, 199, 198, 197],
    "카오스 대반격": [208, 207, 205, 204, 203, 202, 201],
    "카오스 냉기의 얼음산맥": [217, 216, 215, 214, 213, 212, 211, 210, 209],
    "카오스 새로운 시작": [228, 227, 226, 225, 224, 223, 222, 221, 220, 219, 218],
    "카오스 제너레이션": [237, 236, 235, 234, 233, 232, 231, 230, 229],
    "캐릭터 스토리": [238, 241, 240, 239],
  };

  // 새 작품이나 회차가 추가되어도 검토한 198편의 상대 순서는 계속 검증한다.
  const reviewed = new Set(Object.values(order).flat());
  const stories = snapshot.filter((story) => reviewed.has(story.id)).map((story) => ({ ...story, hasImages: story.images.length > 0 }));
  const filters = {
    stories, yearFilter: "all", seriesFilter: "all", query: "",
    unreadOnly: false, continueOnly: false, bookmarkOnly: false, ready: true,
    readIds: new Set<number>(), bookmarkIds: new Set<number>(), progress: new Map<number, number>(),
  };
  const ids = (items: StoryListItem[]) => items.map((item) => item.id);
  const search = (query: string) => filterStories({ ...filters, query });

  it("원본을 뒤집어도 작품 상세·첫 회·뷰어·검색 결과의 읽기 순서가 같다", () => {
    const reversed = [...stories].reverse();
    const pages = getSeriesPages(reversed);
    const series = getStorySeries(stories);
    const cards = getSeriesCards({ series, filtered: stories, sort: "desc", readIds: filters.readIds });
    expect(pages).toHaveLength(28);
    expect(stories).toHaveLength(198);
    for (const { label, episodes } of pages) {
      const expected = order[label];
      expect(ids(episodes), label).toEqual(expected);
      const card = cards.find((card) => card.label === label)!;
      expect(ids(card.matches)).toEqual(expected);
      const first = getSeriesReadingAction(card.matches, filters.readIds, filters.progress, new Map());
      expect(first?.story.id).toBe(expected[0]);
      const filtered = filterStories({ ...filters, seriesFilter: label });
      for (const sort of ["asc", "desc"] as const) {
        const sorted = sort === "asc" ? expected : [...expected].reverse();
        const visible = groupVisibleStories(filtered, sort, sorted.length).flatMap((group) => group.items);
        expect(ids(visible)).toEqual(sorted);
      }
    }
    for (const story of stories) {
      const { siblings, yearLabel } = getStoryNavigation(story, reversed);
      expect(ids(siblings), story.subject).toEqual(order[yearLabel]);
    }
  });

  it("같은 날의 회차 사이에서 목록을 잘라도 첫 회와 마지막 회가 뒤바뀌지 않는다", () => {
    const filtered = search("카오스 새로운 시작");
    expect(ids(groupVisibleStories(filtered, "asc", 3)[0].items)).toEqual([228, 227, 226]);
    expect(ids(groupVisibleStories(filtered, "desc", 3)[0].items)).toEqual([218, 219, 220]);
    const [card] = getSeriesCards({
      series: getStorySeries(stories), filtered: search("라스트 카오스").filter((s) => s.openDt === "20250423"),
      sort: "desc", readIds: filters.readIds,
    });
    expect(ids(card.matches)).toEqual([253, 254, 255, 256]);
    expect(card.representative.id).toBe(256);
  });

  it("표시 작품명으로 검색하면 외전·OST·영상까지 모두 찾는다", () => {
    for (const [label, expected] of Object.entries(order)) {
      expect(new Set(ids(search(label))), label).toEqual(new Set(expected));
    }
    expect(ids(search("  카오스 ： 대 반 격 "))).toEqual(order["카오스 대반격"]);
    expect(ids(search("DASH JUMP"))).toEqual([259, 258, 257]);
    expect(ids(search("바람이되어"))).toEqual([177]);
    expect(ids(search("#권진아"))).toEqual([149]);
    expect(ids(search("블러디 베라"))).toEqual([143, 145, 147, 148, 153]);
    expect(search("  ")).toHaveLength(stories.length);
    expect(search(" : ： ")).toEqual([]);
    expect(search("#")).toEqual([]);
  });

  it("읽음 표시한 중간 회차와 공식 전용 회차를 모든 이어 읽기 목록에서 제외한다", () => {
    const readIds = new Set([228]);
    const progress = new Map([[228, 0.5], [227, 0.5], [226, 0.5]]);
    const lastReadAt = new Map([[228, 30], [227, 20], [226, 10]]);
    const episodes = getStorySeries(search("카오스 새로운 시작"))[0].episodes
      .map((s) => ({ ...s, hasImages: s.id !== 226 }));
    const filtered = filterStories({ ...filters, stories: episodes, readIds, progress, continueOnly: true });
    expect(ids(filtered)).toEqual([227]);
    expect(getContinueReading(episodes, progress, lastReadAt, 3, readIds)).toEqual(filtered);
    expect(getSeriesReadingAction(episodes, readIds, progress, lastReadAt))
      .toEqual({ kind: "next", story: filtered[0] });
  });
});
