import { describe, expect, it } from "vitest";
import snapshot from "../data/stories.json";
import { getCharacters, getRelatedWorks, matchingWork } from "./discovery";
import { getStorySeries } from "./series";
import { filterStories, getReadingQueue, getSeriesCards, groupByYear, splitEpisodeQuery } from "./story-selectors";
import { homeQuery, parseHomeFilters } from "./list-navigation";
import { createReadingBackup, mergeReadingEntries, parseReadingBackup } from "./reading-backup";

const stories = snapshot.map((story) => ({ ...story, hasImages: !!story.images.length }));
const works = getStorySeries(stories);
const search = (query: string, yearFilter = "all") => filterStories({
  stories, yearFilter, seriesFilter: "all", query, unreadOnly: false,
  continueOnly: false, bookmarkOnly: false, ready: true, readIds: new Set(),
  bookmarkIds: new Set(), progress: new Map(),
});

describe("독자의 작품 탐색", () => {
  it("제목에서 구분 기호를 생략한 모든 숫자 회차를 찾는다", () => {
    const numbered = stories.filter((story) => /\s+-\s+\d+화\s*$/.test(story.subject));
    expect(numbered.length).toBeGreaterThan(0);
    for (const story of numbered) {
      expect(search(story.subject.replace(" - ", " "))).toContain(story);
    }
    expect(search("1화").some(({ subject }) => /\d1화/.test(subject))).toBe(false);
  });

  it("1화가 11화와 섞이지 않고 대표 표지는 원래 작품의 것을 쓴다", () => {
    for (const query of ["라스트 카오스 1화", "라스트카오스-1화", "라스트 카오스 — 01화"]) {
      const filtered = search(query);
      expect(filtered.map((item) => item.id)).toEqual([242]);
      const result = getSeriesCards({ series: works, filtered, readIds: new Set(), sort: "desc" });
      expect(result[0].representative.id).toBe(256);
    }
    expect(search("라스트 카오스 99화")).toHaveLength(0);
    expect(matchingWork(works, splitEpisodeQuery("라스트 카오스 99화")!.title)?.label).toBe("라스트 카오스");
  });

  it("부분 읽기와 완독에 따라 작품당 한 개의 이어 읽기 링크를 선택한다", () => {
    const at = new Map([[242, 100], [243, 90]]);
    const progress = new Map([[242, 0.04], [243, 0.3]]);
    const partial = getReadingQueue(works, new Set(), progress, at);
    expect(partial).toHaveLength(1);
    expect(partial[0]).toMatchObject({ kind: "resume", story: { id: 242 }, fraction: 0.04 });
    const queue = getReadingQueue(works, new Set([242]), new Map(), at);
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({ kind: "next", story: { id: 243 }, readCount: 1 });
    expect(getReadingQueue(works, new Set(stories.map(({ id }) => id)), progress, at)).toEqual([]);
  });

  it("라라의 영상과 웹툰을 함께 모으고 한 글자 이름은 태그로 구분한다", () => {
    const people = getCharacters(stories);
    const lara = people.find((entry) => entry.name === "라라")!.episodes;
    expect(lara.map((entry) => entry.id)).toEqual(expect.arrayContaining([177, 176, 175, 173, 156]));
    expect(people.find((entry) => entry.name === "R")!.episodes.map(({id}) => id)).toEqual([181, 180]);
    for (const url of ["?page=characters&character=카인", "?page=stories", "?q=카오스&sort=asc"]) {
      const filters = parseHomeFilters(url);
      expect(parseHomeFilters(homeQuery(filters))).toEqual(filters);
    }
  });

  it("캐릭터 스토리를 실제 공개 연도로 찾고 예전 분류 링크도 유지한다", () => {
    const old = search("", "캐릭터 스토리");
    expect(old).toHaveLength(4);
    for (const story of old) {
      const year = story.openDt.slice(0, 4) + "년";
      expect(search("", year)).toContain(story);
      expect(groupByYear([story])[0].label).toBe(year);
    }
    expect(search("R").map(({ id }) => id).sort()).toEqual([180, 181]);
  });

  it("첫 공개순은 마키가 실린 2007년 작품부터, 최신순은 마지막 공개작부터 보여준다", () => {
    const all = { series: works, filtered: stories, readIds: new Set<number>() };
    const ordered = getSeriesCards({ ...all, sort: "asc" });
    expect(ordered[0]).toMatchObject({ label: "캐릭터 스토리" });
    expect(ordered[0].matches[0].id).toBe(238);
    expect(ordered.map((card) => card.matches[0].openDt))
      .toEqual(ordered.map((card) => card.matches[0].openDt).sort());
    const latest = getSeriesCards({ ...all, sort: "desc" });
    expect(latest[0].latestDt).toBe(stories.map((story) => story.openDt).sort().at(-1));
  });

  it("러프와 히든러프의 이야기를 분리한다", () => {
    const people = getCharacters(stories);
    const ids = (name: string) => people.find((entry) => entry.name === name)?.episodes.map((story) => story.id);
    expect(ids("러프")).toEqual([241]);
    expect(ids("히든러프")).toEqual([239]);
  });

  it("홈에서 고른 묶음을 복원하고 검색과 섞지 않는다", () => {
    for (const shelf of ["recent", "chaos"]) {
      const query = "?shelf=" + shelf;
      expect(homeQuery(parseHomeFilters(query))).toBe(query);
    }
    expect(homeQuery(parseHomeFilters("?shelf=chaos&q=R"))).toBe("?q=R");
  });

  it("카오스 작품을 첫 공개 순서로 잇는다", () => {
    expect(getRelatedWorks(works, "라스트-카오스").map((entry) => entry.id)).toEqual(["카오스-제로"]);
    expect(getRelatedWorks(works, "카오스-제로").find((work) => work.next)?.id).toBe("라스트-카오스");
    expect(getRelatedWorks(works, "라스트-카오스").find((work) => work.next)).toBeUndefined();
    expect(getRelatedWorks(works, "카오스-제너레이션").map((entry) => entry.id)).toEqual(["카오스-새로운-시작"]);
  });

  it("예전 즐겨찾기와 작품 찜, 책갈피를 별개로 백업하고 복원한다", () => {
    const old = { id: 256, readAt: 0, favoritedAt: 20 };
    const added = { id: 256, readAt: 0, seriesFavoritedAt: 100, bookmarkedAt: 200 };
    const backup = parseReadingBackup(JSON.stringify(createReadingBackup([added])));
    expect(mergeReadingEntries([old], backup.entries)).toEqual([{ ...old, ...added }]);
  });
});
