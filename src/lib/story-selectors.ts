import type { ReadingRoute } from "./list-navigation";
import type { StoryEntry } from "./db";
import { parseHashTags } from "./format";
import { PROGRESS } from "./progress";
import { compareEpisodes, getReadingOrder, normalizeStoryText, seriesForStory, seriesLabel, type StorySeries } from "./series";
import type { StoryListItem } from "./types";

export type SortOrder = "desc" | "asc";

export interface YearGroup {
  label: string;
  items: StoryListItem[];
}

export interface SeriesCardData {
  id: string;
  label: string;
  count: number;
  totalCount: number;
  readCount: number;
  latestDt: string;
  representative: StoryListItem;
  matches: StoryListItem[];
}

export interface TimedStory {
  story: StoryListItem;
  at: number;
}

export interface ReadTimelineGroup {
  date: string;
  items: TimedStory[];
}

function rankYearLabel(label: string): [number, string] {
  const m = label.match(/^(\d{4})/);
  if (m) return [0, m[1]];
  return [1, label];
}

// 예전 데이터는 공개 연도 자리에 작품 분류를 담고 있다.
function publicationYear(story: StoryListItem) {
  return story.openYear === "캐릭터 스토리" && /^\d{8}$/.test(story.openDt)
    ? story.openDt.slice(0, 4) + "년" : story.openYear;
}

export function groupByYear(stories: StoryListItem[], sort: SortOrder = "desc"): YearGroup[] {
  const direction = sort === "asc" ? 1 : -1;
  const map = new Map<string, StoryListItem[]>();
  for (const s of stories) {
    const year = publicationYear(s);
    const arr = map.get(year) ?? [];
    arr.push(s);
    map.set(year, arr);
  }
  return [...map.entries()]
    .map(([label, items]) => ({
      label,
      items: items.sort((a, b) => direction * compareEpisodes(a, b)),
    }))
    .sort((a, b) => {
      const [ra, ka] = rankYearLabel(a.label);
      const [rb, kb] = rankYearLabel(b.label);
      if (ra !== rb) return ra - rb;
      if (ra === 0) return direction * ka.localeCompare(kb);
      return ka.localeCompare(kb);
    });
}

export function mapStoriesById(
  stories: StoryListItem[]
): Map<number, StoryListItem> {
  const map = new Map<number, StoryListItem>();
  for (const s of stories) map.set(s.id, s);
  return map;
}

export function getSeriesCounts(
  stories: StoryListItem[]
): Map<string, number> {
  const map = new Map<string, number>();
  for (const s of stories) {
    const k = seriesLabel(s);
    if (!k) continue;
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return map;
}

export function getSeriesReadCounts(
  stories: StoryListItem[],
  readIds: Set<number>
): Map<string, number> {
  const map = new Map<string, number>();
  for (const s of stories) {
    const k = seriesLabel(s);
    if (!k || !readIds.has(s.id)) continue;
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return map;
}

export function getSeriesChoices(stories: StoryListItem[]): string[] {
  const latest = new Map<string, string>();
  for (const s of stories) {
    const k = seriesLabel(s);
    if (!k) continue;
    const cur = latest.get(k);
    if (!cur || s.openDt > cur) latest.set(k, s.openDt);
  }
  return [...latest.entries()]
    .sort((a, b) => {
      if (a[0] === "캐릭터 스토리") return 1;
      if (b[0] === "캐릭터 스토리") return -1;
      return b[1].localeCompare(a[1]);
    })
    .map(([label]) => label);
}

function canContinue(
  story: StoryListItem,
  progress: Map<number, number>,
  readIds: Set<number>
): boolean {
  const fraction = progress.get(story.id) ?? 0;
  return story.hasImages && !readIds.has(story.id)
    && fraction > PROGRESS.NOISE_FLOOR && fraction < PROGRESS.CONTINUE_MAX;
}

// 화수 앞 구분 기호와 띄어쓰기는 무시하되 1화와 11화는 구분한다.
export function splitEpisodeQuery(query: string) {
  const key = normalizeStoryText(query).replace(/^#/, "");
  const match = key.match(/^(.*?)(\d+)화$/);
  return match ? { title: match[1], number: Number(match[2]) } : null;
}

export function filterStories({
  stories,
  yearFilter,
  seriesFilter,
  query,
  unreadOnly,
  continueOnly,
  bookmarkOnly,
  ready,
  readIds,
  bookmarkIds,
  progress,
}: {
  stories: StoryListItem[];
  yearFilter: string;
  seriesFilter: string;
  query: string;
  unreadOnly: boolean;
  continueOnly: boolean;
  bookmarkOnly: boolean;
  ready: boolean;
  readIds: Set<number>;
  bookmarkIds: Set<number>;
  progress: Map<number, number>;
}): StoryListItem[] {
  let list = stories;
  if (yearFilter !== "all") {
    list = list.filter((s) => publicationYear(s) === yearFilter || s.openYear === yearFilter);
  }
  if (seriesFilter !== "all") {
    list = list.filter((s) => seriesLabel(s) === seriesFilter);
  }
  if (query.trim()) {
    const key = normalizeStoryText(query).replace(/^#/, "");
    if (!key) return [];
    const episode = splitEpisodeQuery(key);
    const title = episode?.title ?? key;
    list = list.filter((s) => {
      const subject = normalizeStoryText(s.subject);
      if (episode && Number(subject.match(/(\d+)화/)?.[1]) !== episode.number) return false;
      if (title === "r") return parseHashTags(s.hashTagSubject).includes("R");
      return subject.includes(title) ||
        normalizeStoryText(seriesLabel(s) ?? "").includes(title) ||
        parseHashTags(s.hashTagSubject).some((tag) => normalizeStoryText(tag).includes(title));
    });
  }
  if (unreadOnly && ready) {
    list = list.filter((s) => !readIds.has(s.id));
  }
  if (continueOnly && ready) {
    list = list.filter((s) => canContinue(s, progress, readIds));
  }
  if (bookmarkOnly && ready) {
    list = list.filter((s) => bookmarkIds.has(s.id));
  }
  return list;
}

export function getContinueReading(
  stories: StoryListItem[],
  progress: Map<number, number>,
  lastReadAt: Map<number, number>,
  limit: number,
  readIds: Set<number>
): StoryListItem[] {
  return stories
    .filter((s) => canContinue(s, progress, readIds))
    .sort((a, b) => (lastReadAt.get(b.id) ?? 0) - (lastReadAt.get(a.id) ?? 0) || compareEpisodes(b, a))
    .slice(0, limit);
}

export function getSeriesReadingAction(
  ordered: StoryListItem[],
  readIds: Set<number>,
  progress: Map<number, number>,
  lastReadAt: Map<number, number>
): { kind: "first" | "resume" | "next"; story: StoryListItem } | null {
  const playable = ordered.filter((story) => story.hasImages);
  const first = playable[0];
  if (!first) return null;

  const resume = getContinueReading(playable, progress, lastReadAt, 1, readIds)[0];
  // Iterating in episode order makes the last completed episode win ties for older records.
  const completed = playable.reduce<StoryListItem | undefined>((latest, story) => {
    if (!readIds.has(story.id)) return latest;
    return !latest || (lastReadAt.get(story.id) ?? 0) >= (lastReadAt.get(latest.id) ?? 0) ? story : latest;
  }, undefined);

  if (resume && (!completed || (lastReadAt.get(resume.id) ?? 0) >= (lastReadAt.get(completed.id) ?? 0))) {
    return { kind: "resume", story: resume };
  }
  const next = completed && playable.slice(playable.indexOf(completed) + 1).find((story) => !readIds.has(story.id));
  if (next) return { kind: "next", story: next };
  return resume ? { kind: "resume", story: resume } : { kind: "first", story: first };
}

export function getReadingQueue(
  series: StorySeries[],
  readIds: Set<number>,
  progress: Map<number, number>,
  lastReadAt: Map<number, number>,
  selected?: ReadingRoute,
) {
  const { action: routeAction, works, resumeIndex } = getSeasonReading(series, readIds, progress, lastReadAt, selected);
  const target = works[resumeIndex];
  return series.flatMap((work) => {
    const action = work === target ? routeAction : getSeriesReadingAction(work.episodes, readIds, progress, lastReadAt);
    if (!action || action.kind === "first") return [];
    const read = work.episodes.filter((episode) => readIds.has(episode.id));
    // 다음 작품은 앞 작품을 읽은 시각으로 정렬하고 편수와 위치는 실제 기록만 표시한다.
    const source = work === target && action.kind === "next" ? works.flatMap(item => item.episodes)
      .filter(story => story.hasImages && readIds.has(story.id)) : read;
    const at = action.kind === "resume" ? lastReadAt.get(action.story.id) ?? 0
      : Math.max(0, ...source.map((entry) => lastReadAt.get(entry.id) ?? 0));
    return [{ work, ...action, at, readCount: read.length, fraction: progress.get(action.story.id) ?? 0 }];
  }).sort((a, b) => b.at - a.at);
}

export type ReadingItem = ReturnType<typeof getReadingQueue>[number];

// 작품의 마지막 화까지 읽었을 때도 다음 작품부터 이어지도록 하나의 순서로 계산한다.
export function getSeasonReading(
  series: StorySeries[], readIds: Set<number>, progress: Map<number, number>,
  lastReadAt: Map<number, number>, selected?: ReadingRoute,
) {
  const { first, onward } = getReadingOrder(series, selected === "chaos");
  const works = [...first, ...onward];
  const episodes = works.flatMap(work => work.episodes).filter(story => story.hasImages);
  const unread = episodes.find(story => !readIds.has(story.id));
  const completed = episodes.length > 0 && !unread;
  let action = getSeriesReadingAction(episodes, readIds, progress, lastReadAt);
  // 마지막 화를 먼저 읽었어도 건너뛴 회차가 있으면 첫 미독 회차로 이어 간다.
  if (action?.kind === "first" && unread && episodes.some(story => readIds.has(story.id))) {
    action = { kind: "next", story: unread };
  }
  const target = action?.story;
  const resumeIndex = target ? works.findIndex(work => work.episodes.includes(target)) : 0;
  // 다음 작품에 이미 읽던 회차가 있으면 홈과 서재 양쪽에서 그 위치를 우선한다.
  if (action?.kind === "next") {
    const individual = getSeriesReadingAction(works[resumeIndex].episodes, readIds, progress, lastReadAt);
    if (individual && individual.kind !== "first") action = individual;
  }
  const boundary = first.length;
  const initial = selected === 2 && onward.length && resumeIndex < boundary ? boundary
    : selected === 1 && resumeIndex >= boundary ? 0 : resumeIndex;
  return { works, action, resumeIndex, initial, boundary, completed };
}

export function getSeriesCards({
  series, filtered, readIds, sort,
}: {
  series: StorySeries[];
  filtered: StoryListItem[];
  readIds: Set<number>;
  sort: SortOrder;
}): SeriesCardData[] {
  const matchedIds = new Set(filtered.map((story) => story.id));
  const result: SeriesCardData[] = [];
  for (const { id, label, episodes, representative } of series) {
    const matches = episodes.filter((episode) => matchedIds.has(episode.id));
    if (!matches.length) continue;
    result.push({
      id, label, representative, matches,
      count: matches.length,
      totalCount: episodes.length,
      readCount: episodes.filter((episode) => readIds.has(episode.id)).length,
      latestDt: matches.reduce((latest, story) => story.openDt > latest ? story.openDt : latest, ""),
    });
  }

  result.sort((a, b) => {
    return sort === "asc"
      ? compareEpisodes(a.matches[0], b.matches[0])
      : b.latestDt.localeCompare(a.latestDt);
  });
  return result;
}

export function groupVisibleStories(
  filtered: StoryListItem[],
  sort: SortOrder,
  visibleCount: number
): YearGroup[] {
  // 페이지 경계가 같은 날 공개된 회차 사이에 있어도 전체 순서가 바뀌지 않게 한다.
  const visible: YearGroup[] = [];
  for (const { label, items } of groupByYear(filtered, sort)) {
    if (visibleCount <= 0) break;
    visible.push({ label, items: items.slice(0, visibleCount) });
    visibleCount -= items.length;
  }
  return visible;
}

export function getTimedStories(
  entries: StoryEntry[],
  storyById: Map<number, StoryListItem>,
  field: "bookmarkedAt" | "favoritedAt" | "seriesFavoritedAt"
): TimedStory[] {
  return entries
    .filter((e) => (e[field] ?? 0) > 0)
    .sort((a, b) => (b[field] ?? 0) - (a[field] ?? 0))
    .map((e) => ({ story: storyById.get(e.id), at: e[field] ?? 0 }))
    .filter((x): x is TimedStory => !!x.story);
}

export function getReadTimeline(
  entries: StoryEntry[],
  storyById: Map<number, StoryListItem>
): ReadTimelineGroup[] {
  const byDate = new Map<string, TimedStory[]>();
  for (const e of entries) {
    if (!(e.readAt > 0)) continue;
    const story = storyById.get(e.id);
    if (!story) continue;
    const d = new Date(e.readAt);
    const key = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(
      2,
      "0"
    )}.${String(d.getDate()).padStart(2, "0")}`;
    const arr = byDate.get(key) ?? [];
    arr.push({ story, at: e.readAt });
    byDate.set(key, arr);
  }
  return [...byDate.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, items]) => ({
      date,
      items: items.sort((a, b) => b.at - a.at),
    }));
}

export function getSeriesProgress(
  stories: StoryListItem[],
  readIds: Set<number>
): Array<{ label: string; total: number; read: number; percent: number }> {
  const total = new Map<string, number>();
  const read = new Map<string, number>();
  for (const s of stories) {
    const k = seriesLabel(s);
    if (!k) continue;
    total.set(k, (total.get(k) ?? 0) + 1);
    if (readIds.has(s.id)) read.set(k, (read.get(k) ?? 0) + 1);
  }
  return [...total.entries()]
    .map(([label, t]) => ({
      label,
      total: t,
      read: read.get(label) ?? 0,
      percent: Math.round(((read.get(label) ?? 0) / t) * 100),
    }))
    .filter((x) => x.read > 0)
    .sort((a, b) => b.percent - a.percent);
}

export function getStoryNavigation(
  detail: StoryListItem,
  list: StoryListItem[]
): { siblings: StoryListItem[]; yearLabel: string } {
  const series = seriesForStory(detail);
  const siblings = list
    .filter((story) => story.id === detail.id || (
      story.hasImages && series.id !== "기타" && seriesForStory(story).id === series.id
    ))
    .sort(compareEpisodes);
  return { siblings, yearLabel: series.label };
}
