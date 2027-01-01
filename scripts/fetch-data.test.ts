import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import {
  mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync,
} from "node:fs";
import { checkSnapshot, dataDirectory, main, measureSnapshot, validateDetail, validateListResponse } from "./fetch-data";

vi.mock("node:fs", async (importOriginal) => {
  const fs = await importOriginal<typeof import("node:fs")>();
  return { ...fs, writeFileSync: vi.fn(fs.writeFileSync), renameSync: vi.fn(fs.renameSync) };
});

const item = {
  id: 1, subject: "회차", category: 1, categoryName: null,
  openYearType: null, openDt: "20260204", hashTagSubject: "웹툰", thumbnail: "https://trimage.rhaon.co.kr/a.jpg",
};
const list = { totalCount: 1, list: [{ openYear: "2026년", itemList: [item] }] };
const panel = { itemId: 1, id: 1, imageUrl: item.thumbnail, movieUrl: null, viewOrder: 1, comments: "" };
const detail = { info: { subject: "회차", openDt: "20260204", hashTagSubject: "웹툰", itemList: [panel] } };
// PNG의 너비와 높이를 담은 IHDR까지의 바이트만 사용한다.
const header = () => new Response(Buffer.from("89504e470d0a1a0a0000000d4948445200000320000012c0", "hex"), { status: 206 });
const response = (result: unknown) => new Response(JSON.stringify({ resCd: "0000", result }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

describe("snapshot validation", () => {
  it("decodes file URLs including spaces and Korean path names on the host OS", () => {
    const root = join(process.cwd(), "테스트 폴더");
    const moduleUrl = pathToFileURL(join(root, "scripts", "fetch-data.ts")).href;
    expect(dataDirectory(moduleUrl)).toBe(join(root, "src", "data") + (process.platform === "win32" ? "\\" : "/"));
  });

  it("rejects an empty or duplicate list before it can replace the snapshot", () => {
    expect(() => validateListResponse({ totalCount: 0, list: [] })).toThrow("빈 목록");
    expect(() => validateListResponse({ ...list, list: [{ openYear: "2026년", itemList: [item, item] }] })).toThrow("중복");
    expect(() => validateListResponse({ ...list, totalCount: 2 })).toThrow("그룹 수");
    // Upstream totalCount counts year groups, not individual episodes.
    expect(() => validateListResponse(list)).not.toThrow();
  });

  it("allows video panels with null image and ordering fields", () => {
    for (const movieUrl of ["https://youtu.be/qCWsqsKL8VY", "https://www.youtube.com/watch?t=3&v=qCWsqsKL8VY"]) {
      expect(() => validateDetail({ info: { ...detail.info, itemList: [{ ...panel, imageUrl: null, movieUrl, viewOrder: null }] } }, 1)).not.toThrow();
    }
  });

  it("rejects empty and unrenderable details", () => {
    expect(() => validateDetail({ info: { ...detail.info, itemList: [] } }, 1)).toThrow("빈 패널");
    expect(() => validateDetail({ info: { ...detail.info, itemList: [{ ...panel, imageUrl: null }] } }, 1)).toThrow("모두 없음");
    expect(() => validateDetail({ info: { ...detail.info, itemList: [{ ...panel, imageUrl: "https://example.org/a" }] } }, 1)).toThrow("이미지 주소");
    for (const movieUrl of ["https://notyoutube.com/watch?v=qCWsqsKL8VY", "https://youtu.be/example", "https://youtu.be/qCWsqsKL8VYX"]) {
      const video = { ...panel, imageUrl: null, movieUrl, viewOrder: null };
      expect(() => validateDetail({ info: { ...detail.info, itemList: [video] } }, 1)).toThrow("영상");
    }
  });
});

describe("refresh integrity", () => {
  let dir: string;
  const contents = () => readdirSync(dir).map((name) => [name, readFileSync(join(dir, name), "utf8")]);
  const seed = (id: number, count: number) => {
    const images = Array.from({ length: count }, (_, i) => ({ ...panel, viewOrder: i + 1 }));
    writeFileSync(join(dir, "stories.json"), JSON.stringify([{ ...item, id, openYear: "2026년", images }]));
    writeFileSync(join(dir, "data-meta.json"), JSON.stringify({
      totalCount: 1, latestOpenDt: item.openDt, updatedAt: "2026-01-01T00:00:00.000Z",
    }));
    vi.clearAllMocks();
    return contents();
  };
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "tr-story-test-"));
    vi.useFakeTimers();
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("원본은 정렬해도 저장된 파일에서 뒤집힌 패널 순서는 통과시키지 않는다", () => {
    seed(1, 2);
    const images = [{ ...panel, viewOrder: 2 }, panel];
    expect(() => validateDetail({ info: { ...detail.info, itemList: images } }, 1)).not.toThrow();
    writeFileSync(join(dir, "stories.json"), JSON.stringify([{ ...item, openYear: "2026년", images }]));
    expect(() => checkSnapshot(dir)).toThrow("순번");
  });

  it("기존 제목이 바뀌어도 새 ID만 추가 목록에 한 줄로 기록한다", async () => {
    seed(1, 1);
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const itemList = [{ ...item, id: 2, subject: "새\n회차" }, { ...item, subject: "수정된 제목" }];
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(response({ ...list, list: [{ openYear: "2026년", itemList }] }))
      .mockResolvedValueOnce(response(detail))
      .mockResolvedValueOnce(response(detail))
      .mockResolvedValueOnce(header()));
    const refresh = main(dir);
    await vi.runAllTimersAsync();
    await refresh;
    expect(log).toHaveBeenCalledWith("  snapshot count: 1 -> 2");
    expect(log).toHaveBeenCalledWith("  added: 2 새 회차");
    expect(log).toHaveBeenCalledWith("  removed: none");
    expect(checkSnapshot(dir).totalCount).toBe(2);
  });

  it("편수가 같아도 교체된 ID를 모두 기록하고 두 파일을 보존한다", async () => {
    const original = seed(2, 1);
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const fetch = vi.fn().mockResolvedValueOnce(response(list));
    vi.stubGlobal("fetch", fetch);
    await expect(main(dir)).rejects.toThrow("기존 회차 누락: 2");
    expect(log).toHaveBeenCalledWith("  snapshot count: 1 -> 1");
    expect(log).toHaveBeenCalledWith("  added: 1 회차");
    expect(log).toHaveBeenCalledWith("  removed: 2 회차");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(contents()).toEqual(original);
  });

  it("265번 패널이 14개에서 1개로 감소하면 저장과 확인 시각 갱신을 막는다", async () => {
    const original = seed(265, 14);
    const partial = { ...list, list: [{ openYear: "2026년", itemList: [{ ...item, id: 265 }] }] };
    const onePanel = { info: { ...detail.info, itemList: [{ ...panel, id: 265 }] } };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response(partial)).mockResolvedValueOnce(response(onePanel)));
    const check = expect(main(dir)).rejects.toThrow("detail(265) 패널 감소: 14 → 1");
    await vi.runAllTimersAsync();
    await check;
    expect(contents()).toEqual(original);
    expect(writeFileSync).not.toHaveBeenCalled();
  });

  it("62번의 기존 2번 공백만 허용하고 다른 공백과 순번 중복은 거부한다", () => {
    const panels = (orders: number[]) => ({
      info: { ...detail.info, itemList: orders.map((viewOrder) => ({ ...panel, viewOrder })) },
    });
    expect(() => validateDetail(panels([1, 3, 4, 5, 6]), 62)).not.toThrow();
    expect(() => validateDetail(panels([1, 3, 4, 5, 6]), 63)).toThrow("순번");
    expect(() => validateDetail(panels([1, 3, 4, 6, 7]), 62)).toThrow("순번");
    expect(() => validateDetail(panels([1, 2, 2]), 1)).toThrow("중복");
  });

  it("보유 이미지의 크기만 보충할 때는 전체 확인 시각을 유지하며 중복 URL은 한 번만 읽는다", async () => {
    seed(1, 2);
    const fetch = vi.fn().mockResolvedValueOnce(header());
    vi.stubGlobal("fetch", fetch);
    await measureSnapshot(dir);
    await measureSnapshot(dir);
    const [story] = JSON.parse(readFileSync(join(dir, "stories.json"), "utf8"));
    expect(story.images).toMatchObject([{ width: 800, height: 4800 }, { width: 800, height: 4800 }]);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][1]).toMatchObject({ redirect: "error", headers: { Range: "bytes=0-4095" } });
    expect(checkSnapshot(dir).updatedAt).toBe("2026-01-01T00:00:00.000Z");
  });

  it("저장된 이미지 크기는 유효한 너비와 높이가 쌍으로 있어야 한다", () => {
    seed(1, 1);
    for (const size of [{ width: 20 }, { width: -1, height: 800 }, { width: 0.5, height: 5 }]) {
      writeFileSync(join(dir, "stories.json"), JSON.stringify([
        { ...item, openYear: "2026년", images: [{ ...panel, ...size }] },
      ]));
      expect(() => checkSnapshot(dir)).toThrow("이미지 크기");
    }
  });

  it("수집할 때 기존 URL의 이미지 크기는 재사용한다", async () => {
    seed(1, 1);
    writeFileSync(join(dir, "stories.json"), JSON.stringify([
      { ...item, openYear: "2026년", images: [{ ...panel, width: 900, height: 3200 }] },
    ]));
    const fetch = vi.fn().mockResolvedValueOnce(response(list)).mockResolvedValueOnce(response(detail));
    vi.stubGlobal("fetch", fetch);
    const refresh = main(dir);
    await vi.runAllTimersAsync();
    await refresh;
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(readFileSync(join(dir, "stories.json"), "utf8"))[0].images[0]).toMatchObject({
      width: 900, height: 3200,
    });
  });

  it("메타데이터와 회차 수가 다르면 배포 전 검증에 실패한다", () => {
    seed(1, 1);
    expect(checkSnapshot(dir).totalCount).toBe(1);
    writeFileSync(join(dir, "stories.json"), JSON.stringify([
      { ...item, openYear: "2026년", images: [panel] },
      { ...item, id: 2, openYear: "2026년", images: [panel] },
    ]));
    expect(() => checkSnapshot(dir)).toThrow("메타데이터 불일치");
  });

  it.each(["쓰기", "교체"])("두 번째 파일 %s 실패 시 원래 두 파일만 남긴다", async (operation) => {
    const original = seed(1, 1);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response(list)).mockResolvedValueOnce(response(detail)));
    const fail = () => { throw new Error("모의 저장 실패"); };
    const fs = await vi.importActual<typeof import("node:fs")>("node:fs");
    if (operation === "쓰기") {
      vi.mocked(writeFileSync).mockImplementationOnce(fs.writeFileSync).mockImplementationOnce(fail);
    } else {
      vi.mocked(renameSync).mockImplementationOnce(fs.renameSync).mockImplementationOnce(fail);
    }
    const check = expect(main(dir)).rejects.toThrow("모의 저장 실패");
    await vi.runAllTimersAsync();
    await check;
    expect(contents()).toEqual(original);
  });

  it.each([false, true])("방화벽 차단을 즉시 알리고 원본과 마지막 확인 시각을 보존한다 (상세 %s)", async (atDetail) => {
    const original = seed(1, 1);
    const fetch = vi.fn();
    if (atDetail) fetch.mockResolvedValueOnce(response(list));
    fetch.mockResolvedValueOnce(new Response("<title>WAF Block Page</title>", { status: 403 }));
    vi.stubGlobal("fetch", fetch);
    const rejection = expect(main(dir)).rejects.toThrow("HTTP 403 웹 방화벽 차단");
    await vi.runAllTimersAsync();
    await rejection;
    expect(fetch).toHaveBeenCalledTimes(atDetail ? 2 : 1);
    expect(contents()).toEqual(original);
    expect(writeFileSync).not.toHaveBeenCalled();
  });

  it("preserves BOTH files if a later detail fails, including after retries", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(response({ ...list, list: [{ openYear: "2026년", itemList: [item, { ...item, id: 2 }] }] }))
      .mockResolvedValueOnce(response(detail))
      .mockImplementation(async () => new Response("upstream unavailable", { status: 503 }));
    vi.stubGlobal("fetch", fetch);
    const check = expect(main(dir)).rejects.toThrow("detail(2) 수집 실패");
    await vi.runAllTimersAsync();
    await check;
    expect(writeFileSync).not.toHaveBeenCalled();
    expect(contents()).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(5);
  });

  it("writes both files only after a complete refresh, using bounded requests without Origin", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(response(list)).mockResolvedValueOnce(response(detail))
      .mockResolvedValueOnce(header());
    vi.stubGlobal("fetch", fetch);
    const refresh = main(dir);
    await vi.runAllTimersAsync();
    await refresh;
    expect(checkSnapshot(dir).totalCount).toBe(1);
    expect(writeFileSync).toHaveBeenCalledTimes(2);
    const writes = vi.mocked(writeFileSync).mock.calls;
    expect(JSON.parse(String(writes[0][1]))).toMatchObject([{ images: [{ width: 800, height: 4800 }] }]);
    expect(JSON.parse(String(writes[1][1]))).toMatchObject({ totalCount: 1, latestOpenDt: "20260204" });
    for (const [, options] of fetch.mock.calls as unknown as [string, RequestInit][]) {
      expect(new Headers(options.headers).has("Origin")).toBe(false);
      expect(options.signal).toBeInstanceOf(AbortSignal);
    }
  });
});
