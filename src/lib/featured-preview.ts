import { episodeTitleInSeries, type StorySeries } from "./series";
import type { getSeriesReadingAction } from "./story-selectors";
import { STORY_CATEGORY } from "./types";

export function getFeaturedPreview(
  work: StorySeries,
  reading: ReturnType<typeof getSeriesReadingAction> | undefined,
  readIds: Set<number>,
) {
  const playable = work.episodes.filter(story => story.hasImages);
  const start = reading?.story ?? playable[0];
  const read = playable.filter(story => readIds.has(story.id)).length;
  // 앞 작품을 마쳐 추천된 다음 작품은 실제로 열기 전까지 읽는 중이 아니다.
  const status = read > 0 && read === playable.length ? "모두 읽음"
    : read > 0 || reading?.kind === "resume" ? "읽는 중" : "";
  const action = !start ? "회차 목록"
    : reading?.kind === "resume" ? (start.category === STORY_CATEGORY.VIDEO ? "이어 보기" : "이어 읽기")
    : reading?.kind === "next" ? (read ? "다음 회차" : "다음 작품") : "";
  const episode = start ? episodeTitleInSeries(start.subject, work.label) : "";
  const title = episode === work.label || episode.startsWith(work.label + " ")
    ? episode.slice(work.label.length).trim() : episode;
  return { work, start, status, action, title };
}

export type FeaturedPreview = ReturnType<typeof getFeaturedPreview>;

export function previewStep(
  event: Pick<KeyboardEvent, "key" | "altKey" | "ctrlKey" | "metaKey" | "shiftKey">,
  index: number, count: number, vertical = false,
) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return null;
  switch (event.key) {
    case "Home": return -index;
    case "End": return count - 1 - index;
    case "ArrowLeft": return -1;
    case "ArrowRight": return 1;
    case "ArrowUp": return vertical ? -1 : null;
    case "ArrowDown": return vertical ? 1 : null;
    default: return null;
  }
}

export function shouldTurnPreview(offset: number, width: number, elapsed: number) {
  const distance = Math.abs(offset);
  // 짧게 튕긴 손짓과 링크를 누르며 손끝이 살짝 움직인 경우를 구분한다.
  return distance >= Math.min(64, width * .16)
    || (distance >= 24 && elapsed > 0 && distance / elapsed >= .45);
}
