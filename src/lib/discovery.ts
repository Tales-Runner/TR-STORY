import { parseHashTags } from "./format";
import { compareEpisodes, normalizeStoryText, type StorySeries } from "./series";
import type { StoryListItem } from "./types";

// 원본 제목에서 직접 확인한 회차만 태그에 보완한다. 동명이거나 한 글자 검색의 오탐을 피한다.
const names = [
  "라라", "하랑", "카인", "엘림스", "아벨", "베라", "블러디 베라", "연오", "로로아", "시오넬",
  "담연", "오공", "시호", "닥터헬", "카이", "R", "마키", "러프", "바다", "하루",
];
const extraEpisodes: Record<string, number[]> = { 하루: [227], 카이: [233], 러프: [239] };

export function getCharacters(stories: StoryListItem[]) {
  const entries = stories.map((story) => ({ story, tags: parseHashTags(story.hashTagSubject) }));
  return names.flatMap((name) => {
    const episodes = entries.filter(({ story, tags }) => tags.includes(name) || extraEpisodes[name]?.includes(story.id))
      .map(({ story }) => story).sort(compareEpisodes);
    if (!episodes.length) return [];
    const portrait = episodes.find((story) => story.subject.startsWith(name + "의 이야기"))
      ?? episodes.find((story) => story.subject.includes(name)) ?? episodes[0];
    return [{ name, episodes, portrait }];
  });
}

export const features = [
  { id: "라스트-카오스", quote: "이것은 이미 지나간 시간의 틈새." },
  { id: "하랑의-이야기", quote: "내가 할 수 있는 일은 그저 지켜보는 것 뿐이야." },
  { id: "라라의-이야기", quote: "혼자만의 기억이라도 괜찮아요." },
];

export function seriesInfo(work: StorySeries) {
  const videos = work.episodes.filter((story) => story.category === 2).length;
  const comics = work.episodes.length - videos;
  const start = work.episodes[0].openDt.slice(0, 4);
  const end = work.episodes[work.episodes.length - 1].openDt.slice(0, 4);
  return { years: start === end ? start + "년" : start + "–" + end + "년",
    format: [comics && `웹툰 ${comics}편`, videos && `영상 ${videos}편`].filter(Boolean).join("  ") };
}

export function getRelatedWorks(works: StorySeries[], id: string) {
  const ordered = [...works].sort((a, b) => compareEpisodes(a.episodes[0], b.episodes[0]));
  const current = ordered.find((work) => work.id === id);
  if (!current) return [];
  const chaos = current.label.includes("카오스");
  const group = chaos ? ordered.filter((work) => work.label.includes("카오스")) : ordered;
  const index = group.indexOf(current);
  return [group[index - 1], group[index + 1]].flatMap((work) => work ? [{
    id: work.id, label: work.label, cover: work.representative.thumbnail, years: seriesInfo(work).years,
    caption: (work === group[index - 1] ? "이전" : "다음") + (chaos ? " 카오스 작품" : " 공개작"),
  }] : []);
}

export function matchingWork(works: StorySeries[], title: string) {
  return title && works.find(({ label }) => normalizeStoryText(label) === normalizeStoryText(title)) || null;
}
