import type { ReadingPosition } from "./db";
import type { PanelLoadPlan } from "./viewer-images";

export function validPosition(value: ReadingPosition | undefined, panelCount: number): value is ReadingPosition {
  return !!value && Number.isInteger(value.panel) && value.panel >= 0 && value.panel < panelCount &&
    Number.isFinite(value.offset) && value.offset >= 0 && value.offset <= 1;
}

export function capturePosition(
  container: HTMLElement,
  panels = Array.from(container.querySelectorAll<HTMLElement>("[data-panel]"))
): ReadingPosition | undefined {
  if (!panels.length) return undefined;
  const top = container.getBoundingClientRect().top;
  // 컷은 세로로 쌓이므로 스크롤할 때마다 앞쪽 전체의 좌표를 읽지 않아도 된다.
  let panel = 0;
  let last = panels.length - 1;
  while (panel < last) {
    const mid = Math.floor((panel + last) / 2);
    if (panels[mid].getBoundingClientRect().bottom > top + 1) last = mid;
    else panel = mid + 1;
  }
  const rect = panels[panel].getBoundingClientRect();
  return { panel, offset: Math.min(1, Math.max(0, (top - rect.top) / Math.max(1, rect.height))) };
}

export function positionScrollTop(container: HTMLElement, position: ReadingPosition): number | null {
  const panels = container.querySelectorAll<HTMLElement>("[data-panel]");
  if (!validPosition(position, panels.length)) return null;
  const rect = panels[position.panel].getBoundingClientRect();
  return container.scrollTop + rect.top - container.getBoundingClientRect().top + position.offset * rect.height;
}

// 원본 크기가 있으면 네트워크 응답을 기다리지 않고 바로 맞춘다.
// 비율만 있는 옛 기록은 전체 높이, 컷 기록은 해당 컷까지의 높이만 필요하다.
export function restoreReadingPosition(
  container: HTMLElement,
  progress: number,
  position: ReadingPosition | undefined,
  onAlign: (plan: PanelLoadPlan, settled: boolean) => void
) {
  const panels = Array.from(container.querySelectorAll<HTMLElement>("[data-panel]"));
  const anchor = validPosition(position, panels.length) ? position : undefined;
  const measureThrough = anchor?.panel ?? panels.length - 1;
  const unknown = panels.slice(0, measureThrough + 1).filter(({ dataset }) =>
    dataset.sized !== "true" && dataset.ready !== "true"
  );
  let stopped = false;
  let resize: ResizeObserver | undefined;
  let ready: MutationObserver | undefined;
  const stop = () => {
    stopped = true;
    resize?.disconnect();
    ready?.disconnect();
  };
  const align = () => {
    if (stopped) return;
    const top = anchor ? positionScrollTop(container, anchor) : null;
    container.scrollTop = top ?? progress * (container.scrollHeight - container.clientHeight);
    const first = anchor?.panel ?? capturePosition(container, panels)?.panel ?? 0;
    const settled = unknown.every(({ dataset }) => dataset.ready === "true");
    if (settled) stop();
    onAlign({ first, last: first + 1, measureThrough }, settled);
  };
  if (unknown.length) {
    // 같은 높이로 로드되거나 실패해도 대기를 끝낸다. 높이가 바뀌면 다음 페인트 전에 보정한다.
    resize = new ResizeObserver(align);
    ready = new MutationObserver(align);
    for (const panel of unknown) {
      resize.observe(panel);
      ready.observe(panel, { attributes: true, attributeFilter: ["data-ready"] });
    }
  }
  align();
  return stop;
}

// 영상에는 패널이 없으므로 스크롤로 진행률이나 시청 완료를 기록하지 않는다.
export function measureReadingProgress(container: HTMLElement, readFrom = 0) {
  const panels = Array.from(container.querySelectorAll<HTMLElement>("[data-panel]"));
  const last = panels.at(-1);
  if (!last) return;
  const position = capturePosition(container, panels);
  if (!position) return;
  const atEnd = last.getBoundingClientRect().bottom <= container.getBoundingClientRect().bottom + 8;
  // 이어 읽기 이전에 요청조차 하지 않은 컷만 제외한다. 이미 요청한 컷의
  // 로딩·실패와 이번에 읽는 구간에서 빠르게 넘긴 컷은 여전히 확인해야 한다.
  const first = Math.min(readFrom, position.panel);
  const completed = atEnd && panels.every(({ dataset }, index) =>
    dataset.loaded === "true" ||
    (index < first && dataset.requested !== "true" && dataset.ready !== "true")
  );
  const pendingThrough = atEnd && !completed ? panels.length - 1 : -1;
  const failedPanel = pendingThrough < 0 ? -1 : panels.findIndex(
    (panel) => panel.dataset.ready === "true" && panel.dataset.loaded !== "true"
  );
  const progress = completed ? 1 : Math.min(0.99, (position.panel + position.offset) / panels.length);
  return { progress, position, completed, pendingThrough, failedPanel };
}
