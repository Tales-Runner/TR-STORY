export { getStorySeries as getSeriesPages } from "./series";

export function seriesPath(id: string): string {
  return `/series/${encodeURIComponent(id)}/`;
}

export function seriesDescription(label: string, count: number): string {
  return `테일즈런너 ${label} 회차 목록. 웹툰·영상 ${count}편, 이어 읽기와 책갈피. 테런 스토리 비공식 모바일 뷰어.`;
}
