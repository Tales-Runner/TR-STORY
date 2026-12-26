import { describe, expect, it } from "vitest";
import { getFeaturedPreview, previewStep, shouldTurnPreview } from "./featured-preview";
import type { StorySeries } from "./series";
import type { StoryListItem } from "./types";

const first: StoryListItem = {
  id: 1, subject: "별빛 - 프롤로그", category: 1, hasImages: true,
  hashTagSubject: "별빛", openDt: "20260101", openYear: "2026년", thumbnail: "",
};
const second = { ...first, id: 2, subject: "별빛 - 1화 여행길" };
const work: StorySeries = { id: "별빛", label: "별빛", episodes: [first, second], representative: second };

describe("정주행 표지와 작품 목록", () => {
  it("대표 장면이나 배열 순번 대신 실제로 여는 회차의 제목을 표시한다", () => {
    expect(getFeaturedPreview(work, undefined, new Set())).toMatchObject({
      start: first, action: "", title: "프롤로그", status: "",
    });
    expect(getFeaturedPreview(work, { kind: "resume", story: second }, new Set())).toMatchObject({
      start: second, action: "이어 읽기", title: "1화 여행길", status: "읽는 중",
    });
  });

  it("다음 회차가 새 작품의 첫 화라면 그 작품에 읽는 중 표시를 붙이지 않는다", () => {
    expect(getFeaturedPreview(work, { kind: "next", story: first }, new Set([3]))).toMatchObject({
      action: "다음 작품", title: "프롤로그", status: "",
    });
    expect(getFeaturedPreview(work, { kind: "next", story: second }, new Set([1]))).toMatchObject({
      action: "다음 회차", title: "1화 여행길", status: "읽는 중",
    });
  });

  it("마지막 회차만 본 작품과 모든 회차를 읽은 작품을 구분한다", () => {
    expect(getFeaturedPreview(work, undefined, new Set([2])).status).toBe("읽는 중");
    expect(getFeaturedPreview(work, undefined, new Set([1, 2]))).toMatchObject({
      start: first, action: "", status: "모두 읽음",
    });
  });

  it("영상과 표지에서 열 수 없는 회차의 동작을 구분한다", () => {
    const video = { ...first, subject: work.label, category: 2 };
    const single = { ...work, episodes: [video] };
    expect(getFeaturedPreview(single, undefined, new Set())).toMatchObject({ action: "", title: "" });
    expect(getFeaturedPreview(single, { kind: "resume", story: video }, new Set())).toMatchObject({
      action: "이어 보기", title: "",
    });
    const unavailable = { ...first, hasImages: false };
    expect(getFeaturedPreview({ ...work, episodes: [unavailable] }, undefined, new Set())).toMatchObject({
      action: "회차 목록", start: undefined, status: "",
    });
  });
});

describe("정주행 미리보기 조작", () => {
  const key = { key: "ArrowDown", altKey: false, ctrlKey: false, metaKey: false, shiftKey: false };
  it("세로 7작품도 위아래로 움직이며 가로 목록에서는 페이지 스크롤을 허용한다", () => {
    expect(previewStep(key, 1, 7, true)).toBe(1);
    expect(previewStep({ ...key, key: "ArrowUp" }, 1, 7, true)).toBe(-1);
    expect(previewStep(key, 1, 7, false)).toBeNull();
    expect(previewStep({ ...key, key: "ArrowLeft", altKey: true }, 1, 7)).toBeNull();
  });

  it("선택한 순서에서 처음과 끝으로 이동한다", () => {
    expect(previewStep({ ...key, key: "Home" }, 2, 7)).toBe(-2);
    expect(previewStep({ ...key, key: "End" }, 2, 7)).toBe(4);
  });

  it("짧은 탭은 넘기지 않고 빠른 손짓과 길게 끈 동작은 양방향 모두 반영한다", () => {
    expect(shouldTurnPreview(12, 360, 8)).toBe(false);
    expect(shouldTurnPreview(-30, 360, 200)).toBe(false);
    expect(shouldTurnPreview(-30, 360, 50)).toBe(true);
    expect(shouldTurnPreview(60, 360, 400)).toBe(true);
  });
});
