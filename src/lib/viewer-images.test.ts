import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WebtoonImage } from "../components/webtoon-image";
import { fetchStoryDetail, fetchStoryList } from "./api";
import { getRelatedWorks } from "./discovery";
import { getStorySeries } from "./series";
import { capturePosition, measureReadingProgress, restoreReadingPosition } from "./reading-position";
import { needsPanel, nextImageSources, nextImageToPreload, type PanelLoadPlan } from "./viewer-images";

function viewer(heights: number[], unknown: number[] = []) {
  const panels = heights.map((_, i) => ({
    dataset: { sized: String(!unknown.includes(i)), requested: "false", ready: "false", loaded: "false" },
    getBoundingClientRect: () => {
      const top = heights.slice(0, i).reduce((a, b) => a + b, 0) - container.scrollTop;
      return { top, height: heights[i], bottom: top + heights[i] };
    },
  }));
  const container = {
    scrollTop: 0,
    clientHeight: 600,
    get scrollHeight() { return heights.reduce((a, b) => a + b, 0) + 300; },
    getBoundingClientRect: () => ({ top: 0, bottom: 600 }),
    querySelectorAll: () => panels,
  } as unknown as HTMLElement;
  const requests = (plan: PanelLoadPlan) => panels.flatMap(({ dataset }, i) =>
    needsPanel(i, dataset.sized === "true", plan) ? [i] : []);
  return { container, panels, requests };
}

function observePanels() {
  const resized = vi.fn();
  const changed = vi.fn();
  let resize!: () => void;
  let ready!: () => void;
  vi.stubGlobal("ResizeObserver", class {
    constructor(fn: () => void) { resize = fn; }
    observe = resized;
    disconnect() {}
  });
  vi.stubGlobal("MutationObserver", class {
    constructor(fn: () => void) { ready = fn; }
    observe = changed;
    disconnect() {}
  });
  return { resized, changed, resize: () => resize(), ready: () => ready() };
}

afterEach(() => vi.unstubAllGlobals());

describe("웹툰 이미지 공간과 이어 읽기", () => {
  it("요청 전부터 컷의 원본 비율을 확보하고 잘못된 크기는 기존 대체 높이로 처리한다", () => {
    const props = { src: "https://trimage.rhaon.co.kr/1.jpg", alt: "1", panel: 0, width: 800, height: 5200 };
    const initial = renderToStaticMarkup(createElement(WebtoonImage, { ...props, plan: null }));
    expect(initial).toContain("aspect-ratio:800 / 5200");
    expect(initial).not.toContain("<img");
    const loaded = renderToStaticMarkup(createElement(WebtoonImage, { ...props, plan: { first: 0, last: 1 } }));
    expect(loaded).toContain('width="800" height="5200"');
    expect(loaded).toContain('loading="eager"');
    expect(loaded).toContain('referrerPolicy="no-referrer"');
    for (const width of [undefined, 0, -1, NaN]) {
      const fallback = renderToStaticMarkup(createElement(WebtoonImage, { ...props, width, plan: null }));
      expect(fallback).toContain("min-height:400px");
      expect(fallback).not.toContain("aspect-ratio");
    }
  });

  it("33장 중 28번째 컷을 앞부분 응답 없이 즉시 복원하고 해당 컷과 다음 컷을 우선 요청한다", () => {
    const { container, requests } = viewer(Array(33).fill(2400));
    const position = { panel: 27, offset: 0.375 };
    const align = vi.fn();
    restoreReadingPosition(container, 0.83, position, align);
    expect(capturePosition(container)).toEqual(position);
    expect(align).toHaveBeenCalledTimes(1);
    const [plan, settled] = align.mock.calls[0];
    expect(settled).toBe(true);
    expect(requests(plan)).toEqual([27, 28]);
  });

  it("앞쪽에 크기 없는 컷이 있으면 그 컷만 추가하고 높이가 바뀌어도 같은 위치로 맞춘다", () => {
    const { resized, changed, resize, ready } = observePanels();
    const heights = [1600, 400, 2400, 1600, 400];
    const { container, panels, requests } = viewer(heights, [1, 4]);
    const position = { panel: 2, offset: 0.25 };
    const align = vi.fn();
    restoreReadingPosition(container, 0.48, position, align);
    expect(requests(align.mock.calls[0][0])).toEqual([1, 2, 3]);
    expect(resized.mock.calls).toEqual([[panels[1]]]);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(align.mock.calls[0][1]).toBe(false);
    heights[1] = 3600;
    resize();
    expect(capturePosition(container)).toEqual(position);
    panels[1].dataset.ready = "true";
    ready();
    expect(align.mock.lastCall?.[1]).toBe(true);
    container.scrollTop = 0;
    resize();
    expect(container.scrollTop).toBe(0);
  });

  it("비율 복원 중에는 뒤쪽 미측정 컷도 반영하되 사용자가 움직인 뒤에는 재정렬하지 않는다", () => {
    const { resize, ready } = observePanels();
    const heights = [1200, 1200, 1200, 1200, 400];
    const { container, panels, requests } = viewer(heights, [4]);
    const align = vi.fn();
    const stop = restoreReadingPosition(container, 0.25, undefined, align);
    expect(requests(align.mock.calls[0][0])).toEqual([1, 2, 4]);
    heights[4] = 2400;
    resize();
    expect(container.scrollTop).toBe((container.scrollHeight - container.clientHeight) / 4);
    stop();
    container.scrollTop = 1900;
    panels[4].dataset.ready = "true";
    ready();
    expect(container.scrollTop).toBe(1900);
  });

  it("비율만 남았거나 컷 기록이 손상되면 실제 스크롤 가능 높이에서 위치를 구한다", () => {
    const { container, requests } = viewer([1000, 3000, 800, 1500]);
    for (const position of [undefined, { panel: 9, offset: 0.3 }]) {
      const align = vi.fn();
      restoreReadingPosition(container, 0.5, position, align);
      expect(container.scrollTop).toBe(3000);
      expect(requests(align.mock.calls[0][0])).toEqual([1, 2]);
      expect(align.mock.calls[0][1]).toBe(true);
    }
  });

  it("이어 읽기 전 미요청 컷만 면제하고 중간 누락, 실제 로딩과 오류는 재시도까지 기다린다", () => {
    const { container, panels } = viewer(Array(8).fill(1200));
    container.scrollTop = container.scrollHeight - container.clientHeight;
    const check = () => measureReadingProgress(container, 4);
    for (const i of [4, 5, 7]) panels[i].dataset.loaded = "true";
    expect(check()).toMatchObject({ completed: false, pendingThrough: 7, failedPanel: -1 });
    panels[6].dataset.loaded = "true";
    expect(check()).toMatchObject({ completed: true, progress: 1 });
    expect(measureReadingProgress(container, 2)?.completed).toBe(false);
    panels[3].dataset.requested = "true";
    expect(check()).toMatchObject({ completed: false, failedPanel: -1 });
    panels[3].dataset.ready = "true";
    expect(check()).toMatchObject({ completed: false, failedPanel: 3 });
    panels[3].dataset.loaded = "true";
    expect(check()?.completed).toBe(true);
    container.scrollTop = 0;
    expect(check()?.completed).toBe(false);
  });
});

describe("다음 회차 이미지 미리 불러오기", () => {
  it("카오스 제로의 일반 경로에서는 영상을 건너뛰고 카오스 경로에서는 라스트 카오스 첫 이미지를 선택한다", async () => {
    const works = getStorySeries(await fetchStoryList());
    const next = (chaos: boolean) => getRelatedWorks(works, "카오스-제로", chaos)
      .find(work => work.next)?.adjacentEpisodeId;
    const sources = await nextImageSources([next(false), next(true)], fetchStoryDetail);
    expect(nextImageToPreload(sources, next(false))).toBeUndefined();
    const url = (await fetchStoryDetail(242))?.images[0].imageUrl;
    expect(url).toBeTruthy();
    expect(nextImageToPreload(sources, next(true))).toBe(url);
    expect(nextImageToPreload(sources, undefined)).toBeUndefined();
    for (const connection of [{ saveData: true }, { effectiveType: "2g" }, { effectiveType: "slow-2g" }]) {
      expect(nextImageToPreload(sources, next(true), connection)).toBeUndefined();
    }
  });

  it("중복 회차는 한 번만 조회하고 외부 이미지나 조회 실패는 건너뛴다", async () => {
    const detail = vi.fn(async (id: number) => {
      if (id === 2) throw new Error("누락된 회차");
      return { images: [{ imageUrl: "https://invalid.example/1.jpg", movieUrl: null, viewOrder: 1 }] };
    });
    expect(await nextImageSources([1, 1, 2, undefined], detail)).toEqual({});
    expect(detail).toHaveBeenCalledTimes(2);
  });
});
