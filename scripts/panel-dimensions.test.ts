import { afterEach, describe, expect, it, vi } from "vitest";
import { fillDimensions } from "./panel-dimensions";
import type { StoryImage } from "../src/lib/types";

const address = "https://trimage.rhaon.co.kr/images/library/story/photo.jpg";
const makePanel = (imageUrl = address): StoryImage => ({ imageUrl, movieUrl: null, viewOrder: 1 });

afterEach(() => vi.unstubAllGlobals());

describe("웹툰 원본 크기 수집", () => {
  it("긴 JPEG 헤더가 잘리면 범위를 넓히고 크기를 찾는 즉시 읽기를 중단한다", async () => {
    const prefix = new Uint8Array(4102);
    prefix.set([0xff, 0xd8, 0xff, 0xe1, 0x10, 0x02]);
    const cancel = vi.fn();
    const second = new ReadableStream({
      start(c) {
        c.enqueue(prefix);
        c.enqueue(Uint8Array.of(0xff, 0xc0, 0, 17, 8, 0x12, 0xc0, 3, 0x20));
      },
      cancel,
    });
    const fetch = vi.fn().mockResolvedValueOnce(new Response(prefix.slice(0, 4096)))
      .mockResolvedValueOnce(new Response(second));
    vi.stubGlobal("fetch", fetch);
    const panel = makePanel();
    await fillDimensions([panel]);
    expect(panel).toMatchObject({ width: 800, height: 4800 });
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it("영상과 외부 도메인은 요청하지 않고 헤더 오류 시에는 잘못된 크기를 기록하지 않는다", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(new Response("서버 오류", { status: 503 }))
      .mockResolvedValueOnce(new Response("invalid"));
    vi.stubGlobal("fetch", fetch);
    const input = [makePanel(), makePanel(address + "?changed"), makePanel("https://example.org/photo.jpg"),
      { imageUrl: null, movieUrl: "https://youtu.be/qCWsqsKL8VY", viewOrder: null }];
    const before = structuredClone(input);
    const { missing } = await fillDimensions(input, [{ ...makePanel(address + "?old"), width: 600, height: 900 }]);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(missing).toBe(3);
    expect(input).toEqual(before);
  });
});
