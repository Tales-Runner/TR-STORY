import { isSafeImageUrl } from "./format";
import type { StoryDetail } from "./types";

export interface PanelLoadPlan {
  first: number;
  last: number;
  measureThrough?: number;
}

export function needsPanel(index: number, sized: boolean, plan: PanelLoadPlan | null) {
  if (!plan) return false;
  return (index >= plan.first && index <= plan.last) ||
    (!sized && index <= (plan.measureThrough ?? -1));
}

// 정적 페이지에는 두 경로의 후보만 담고, 실제 요청은 현재 경로의 다음 회차로 제한한다.
export async function nextImageSources(
  ids: (number | undefined)[],
  fetchDetail: (id: number) => Promise<Pick<StoryDetail, "images"> | null>
) {
  const sources: Record<number, string> = {};
  await Promise.all(Array.from(new Set(ids), async (id) => {
    if (id === undefined) return;
    const detail = await fetchDetail(id).catch(() => null);
    const url = detail?.images[0]?.imageUrl;
    if (url && isSafeImageUrl(url)) sources[id] = url;
  }));
  return sources;
}

export function nextImageToPreload(
  sources: Record<number, string>,
  nextId: number | undefined,
  connection?: { saveData?: boolean; effectiveType?: string }
) {
  if (nextId === undefined || connection?.saveData ||
      ["slow-2g", "2g"].includes(connection?.effectiveType ?? "")) return;
  return sources[nextId];
}
