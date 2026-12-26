import { afterEach, describe, expect, it, vi } from "vitest";
import snapshot from "../data/stories.json";
import {
  homeQuery, parseHomeFilters, previewRoute, readingPath, rememberReadingRoute, resolveReadingRoute,
  type ReadingRoute,
} from "./list-navigation";
import { CHAOS_ORDER, getStorySeries } from "./series";
import { getReadingQueue, getSeasonReading } from "./story-selectors";
import { isChaosRoute } from "./use-chaos-route";

const series = getStorySeries(snapshot.map(story => ({ ...story, hasImages: !!story.images.length })));
const chaosIds = series.filter(work => CHAOS_ORDER.includes(work.id)).flatMap(work => work.episodes.map(story => story.id));

describe("정주행 순서 기억", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("명시적 선택과 공유 주소가 저장된 순서에 우선하고, 검색·정렬 주소는 유지된다", () => {
    const storage = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) });
    const search = "?q=Zero&sort=desc&view=episode";
    expect(resolveReadingRoute("")).toBeUndefined();
    rememberReadingRoute("chaos");
    expect(resolveReadingRoute(search)).toBe("chaos");
    expect(homeQuery(parseHomeFilters(search))).toBe(search);
    expect(resolveReadingRoute("?season=1")).toBe(1);
    rememberReadingRoute(2);
    expect(resolveReadingRoute("")).toBe(2);
    expect(resolveReadingRoute("?route=chaos")).toBe("chaos");
    expect(storage.size).toBe(1);
  });

  it("저장소가 차단되어도 공유 주소로 선택할 수 있다", () => {
    const blocked = () => { throw new Error("blocked"); };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });
    expect(() => rememberReadingRoute(1)).not.toThrow();
    expect(resolveReadingRoute("")).toBeUndefined();
    expect(resolveReadingRoute("?route=chaos")).toBe("chaos");
  });

  it("시작 시즌은 읽기 전까지 기억하고, 읽은 뒤에는 시즌 경계도 이어 읽는다", () => {
    const start = previewRoute(undefined, 2, false);
    const first = getSeasonReading(series, new Set(), new Map(), new Map(), start);
    expect(first.works[first.initial].episodes[0].id).toBe(179);
    const active = previewRoute(undefined, 1, true);
    const next = getSeasonReading(series, new Set([180]), new Map(), new Map(), active);
    expect(next.works[next.initial].episodes[0].id).toBe(179);
    expect(previewRoute(1, "chaos", true)).toBe(1);
    expect(previewRoute(undefined, "chaos", true)).toBe("chaos");
  });

  it("카오스 선택은 일곱 작품의 링크에만 이어진다", () => {
    for (const work of series) {
      const path = `/stories/${work.episodes[0].id}/`;
      expect(readingPath(path, isChaosRoute("chaos", work.id))).toBe(
        CHAOS_ORDER.includes(work.id) ? path + "?route=chaos" : path,
      );
      expect(readingPath(path, isChaosRoute(1, work.id))).toBe(path);
    }
  });
});

describe("홈과 내 서재의 정주행 이어 읽기", () => {
  it.each<[ReadingRoute, number, number]>([
    ["chaos", 197, 186], ["chaos", 182, 242],
    [1, 197, 196], [1, 182, 181], [1, 180, 179],
  ])("%s 순서에서 %i화 다음 작품은 %i화이며 실제 읽음 기록은 바뀌지 않는다", (route, lastId, nextId) => {
    const work = series.find(work => work.episodes.at(-1)?.id === lastId)!;
    const readIds = new Set(work.episodes.map(story => story.id));
    const at = new Map([[lastId, 100]]);
    const home = getSeasonReading(series, readIds, new Map(), at, route);
    expect(home).toMatchObject({ completed: false, action: { kind: "next", story: { id: nextId } } });
    const queue = getReadingQueue(series, readIds, new Map(), at, route);
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({ kind: "next", story: { id: nextId }, readCount: 0, fraction: 0, at: 100 });
    expect(readIds.size).toBe(work.episodes.length);
    expect(at.has(nextId)).toBe(false);
  });

  it("이미 읽다가 멈춘 다음 작품과 별도의 개별 이어 읽기를 중복 없이 보존한다", () => {
    const readIds = new Set([200, 199, 198, 197]);
    const progress = new Map([[185, .52], [179, .31]]);
    const at = new Map([[197, 100], [185, 90], [179, 60]]);
    const home = getSeasonReading(series, readIds, progress, at, "chaos");
    expect(home.action).toMatchObject({ kind: "resume", story: { id: 185 } });
    const queue = getReadingQueue(series, readIds, progress, at, "chaos");
    expect(queue.map(item => item.story.id)).toEqual([185, 179]);
    expect(queue[0]).toMatchObject({ kind: "resume", fraction: .52 });
  });

  it("다른 작품의 활동을 카오스 정주행의 기록으로 사용하지 않는다", () => {
    const readIds = new Set([197, 196]);
    const at = new Map([[197, 100], [196, 120]]);
    const chaos = getReadingQueue(series, readIds, new Map(), at, "chaos");
    expect(chaos.map(({ story, at }) => [story.id, at])).toEqual([[195, 120], [186, 100]]);
    const general = getReadingQueue(series, readIds, new Map(), at, 1);
    expect(general.map(({ story }) => story.id)).toEqual([195]);
  });

  it("시간만 있는 기록이나 미세한 스크롤은 대기열이나 완독 상태를 만들지 않는다", () => {
    const progress = new Map([[237, .01], [228, 1]]);
    const at = new Map([[237, 10], [228, 40]]);
    expect(getReadingQueue(series, new Set(), progress, at, "chaos")).toEqual([]);
    expect(getSeasonReading(series, new Set(), progress, at, "chaos")).toMatchObject({
      completed: false, action: { kind: "first", story: { id: 237 } },
    });
    expect(getSeasonReading([], new Set(), new Map(), new Map()).completed).toBe(false);
  });

  it("건너뛴 회차가 있으면 마지막 화를 읽어도 전체 완독이 아니다", () => {
    const read = new Set([237, 256]);
    const route = getSeasonReading(series, read, new Map(), new Map(), "chaos");
    expect(route).toMatchObject({ completed: false, action: { kind: "next", story: { id: 236 } } });
    const allChaos = new Set(chaosIds);
    expect(getSeasonReading(series, allChaos, new Map(), new Map(), "chaos").completed).toBe(true);
    expect(getReadingQueue(series, allChaos, new Map(), new Map(), "chaos")).toEqual([]);
    expect(getSeasonReading(series, allChaos, new Map(), new Map()).completed).toBe(false);
    const all = new Set(snapshot.map(({ id }) => id));
    expect(getSeasonReading(series, all, new Map(), new Map()).completed).toBe(true);
  });

  it("공식 사이트 전용 회차는 완독 조건과 다음 회차에서 제외한다", () => {
    const work = series.find(work => work.id === "카오스-제로")!;
    const episodes = work.episodes.map(story => ({ ...story, hasImages: story.id === 186 }));
    const selected = [{ ...work, episodes }];
    expect(getSeasonReading(selected, new Set([186]), new Map(), new Map()).completed).toBe(true);
    expect(getReadingQueue(selected, new Set([182]), new Map(), new Map())).toEqual([]);
  });
});
