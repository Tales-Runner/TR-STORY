import { parseHashTags } from "./format";
import type { StoryListItem } from "./types";

interface SeriesDefinition {
  id: string;
  label: string;
  tags: string[];
  representativeId: number;
}

// 정주행 미리보기용 장면만 지정한다. 작품 목록과 검색에는 대표 표지를 유지한다.
const previewScenes = new Map([
  ["카오스-제너레이션", 235],
  ["카오스-새로운-시작", 222],
  ["카오스-냉기의-얼음산맥", 216],
  ["카오스-대반격", 207],
  ["카오스-어둠의-날개", 200],
  ["카오스-제로", 186],
  ["라스트-카오스", 252],
  ["라라in-테일즈-아카데미", 179],
]);

// 작품 단위로 정주행한다. 확정한 경계 이후는 다음 시즌의 끝을 추정하지 않고 첫 공개순을 따른다.
export const SEASON_ONE = [
  "캐릭터-스토리", "카오스-제너레이션", "카오스-새로운-시작", "카오스-냉기의-얼음산맥",
  "카오스-대반격", "카오스-어둠의-날개", "테런어드벤처", "카오스-제로", "시즌1-에필로그",
];
export const SEASON_TWO_START = "라라in-테일즈-아카데미";

// 카오스만 읽을 때의 순서는 시즌 구분이나 미리보기 장면과 별개로 유지한다.
export const CHAOS_ORDER = [
  "카오스-제너레이션", "카오스-새로운-시작", "카오스-냉기의-얼음산맥", "카오스-대반격",
  "카오스-어둠의-날개", "카오스-제로", "라스트-카오스",
];

function getChaosSeries(series: StorySeries[]) {
  const byId = new Map(series.map(work => [work.id, work]));
  return CHAOS_ORDER.flatMap(id => byId.get(id) ?? []);
}

export function getReadingOrder(series: StorySeries[], chaos = false) {
  if (chaos) return { first: getChaosSeries(series), onward: [] };
  const byId = new Map(series.map(work => [work.id, work]));
  const first = SEASON_ONE.flatMap(id => byId.get(id) ?? []);
  const academy = byId.get(SEASON_TWO_START);
  const later = series.filter(work => !SEASON_ONE.includes(work.id) && work !== academy)
    .sort((a, b) => compareEpisodes(a.episodes[0], b.episodes[0]));
  return { first, onward: academy ? [academy, ...later] : later };
}

export function previewScene(work: StorySeries) {
  return work.episodes.find((story) => story.id === previewScenes.get(work.id)) ?? work.representative;
}

// 공개 주소로 사용 중인 ID는 표시 이름이나 원본 태그가 바뀌어도 유지한다.
export const SERIES_CATALOG: SeriesDefinition[] = [
  { id: "테일즈-아틀리에", label: "테일즈 아틀리에", tags: ["테일즈아틀리에"], representativeId: 265 },
  { id: "DashJump", label: "DashJump", tags: ["DashJump"], representativeId: 259 },
  { id: "라스트-카오스", label: "라스트 카오스", tags: ["라스트카오스"], representativeId: 256 },
  { id: "데저트-킹덤", label: "데저트 킹덤", tags: ["데저트 킹덤"], representativeId: 69 },
  { id: "도화연가", label: "도화연가", tags: ["도화연가"], representativeId: 61 },
  { id: "바우나비-아일랜드", label: "바우나비 아일랜드", tags: ["바우나비 아일랜드"], representativeId: 66 },
  { id: "차원관리국", label: "차원관리국", tags: ["차원관리국"], representativeId: 75 },
  { id: "저승컴퍼니", label: "저승컴퍼니", tags: ["저승컴퍼니"], representativeId: 85 },
  { id: "이클립스", label: "이클립스", tags: ["이클립스"], representativeId: 93 },
  { id: "감정의-제도", label: "감정의 제도", tags: ["감정의 제도"], representativeId: 107 },
  { id: "테일즈-드림", label: "테일즈 드림", tags: ["테일즈 드림"], representativeId: 119 },
  { id: "언더월드", label: "언더월드", tags: ["언더월드"], representativeId: 143 },
  { id: "테일즈-시크릿", label: "테일즈 시크릿", tags: ["테일즈 시크릿", "테일즈"], representativeId: 156 },
  { id: "체이서,-그-후-이야기", label: "체이서, 그 후 이야기", tags: ["체이서"], representativeId: 161 },
  { id: "이매망량", label: "이매망량", tags: ["이매망량"], representativeId: 162 },
  { id: "테일즈-프론티어", label: "테일즈 프론티어", tags: ["테일즈프론티어"], representativeId: 169 },
  { id: "하랑의-이야기", label: "하랑의 이야기", tags: ["하랑"], representativeId: 174 },
  { id: "라라의-이야기", label: "라라의 이야기", tags: ["라라"], representativeId: 173 },
  { id: "라라in-테일즈-아카데미", label: "라라in 테일즈 아카데미", tags: ["테일즈 아카데미"], representativeId: 175 },
  { id: "카오스-제로", label: "카오스 제로", tags: ["카오스제로"], representativeId: 182 },
  { id: "시즌1-에필로그", label: "시즌1 에필로그", tags: ["시즌1"], representativeId: 181 },
  { id: "테런어드벤처", label: "테런어드벤처", tags: ["테런어드벤처"], representativeId: 191 },
  { id: "카오스-어둠의-날개", label: "카오스 어둠의 날개", tags: ["카오스 어둠의 날개"], representativeId: 200 },
  { id: "카오스-대반격", label: "카오스 대반격", tags: ["카오스대반격"], representativeId: 208 },
  { id: "카오스-냉기의-얼음산맥", label: "카오스 냉기의 얼음산맥", tags: ["카오스 냉기의 얼음산맥"], representativeId: 217 },
  { id: "카오스-새로운-시작", label: "카오스 새로운 시작", tags: ["카오스 새로운 시작"], representativeId: 222 },
  { id: "카오스-제너레이션", label: "카오스 제너레이션", tags: ["카오스제너레이션"], representativeId: 229 },
  { id: "캐릭터-스토리", label: "캐릭터 스토리", tags: ["캐릭터 스토리"], representativeId: 238 },
];

// 같은 날 공개된 회차는 원제의 화수·상하편 순으로, 번호가 없는 영상은 원본 목록 순으로 둔다.
// 과거 작품과 라스트 카오스의 ID 방향이 다르므로 날짜나 ID만으로는 순서를 복원할 수 없다.
const sameDayOrder = new Map([
  [228, 227, 226, 225, 224, 223, 222, 221, 220, 219, 218], // 카오스 새로운 시작
  [217, 216, 215, 214, 213, 212, 211, 210, 209], // 카오스 냉기의 얼음산맥
  [208, 207, 205, 204, 203, 202, 201], // 카오스 대반격
  [200, 199, 198, 197], // 카오스 어둠의 날개
  [194, 193], // 테런어드벤처
  [182, 181, 180], // 카오스 제로, 시즌1 에필로그
  [177, 176], // 라라의 이야기
  [174, 173], // 하랑의 이야기, 라라의 이야기
  [169, 168], // 테일즈 프론티어
  [160, 159], [158, 157], [156, 155], // 테일즈 시크릿
  [153, 152, 151], [150, 149], [145, 144], // 언더월드
  [71, 67], // 바우나비 아일랜드
  [253, 254, 255, 256], // 라스트 카오스
].flatMap((ids) => ids.map((id, index) => [id, index] as const)));

export function compareEpisodes(a: StoryListItem, b: StoryListItem): number {
  return a.openDt.localeCompare(b.openDt)
    || (sameDayOrder.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (sameDayOrder.get(b.id) ?? Number.MAX_SAFE_INTEGER)
    || a.id - b.id;
}

export function normalizeStoryText(value: string): string {
  return value.replace(/[\s:：–—−-]/g, "").toLowerCase();
}

const byTag = new Map(SERIES_CATALOG.flatMap((series) =>
  series.tags.map((tag) => [tag, series] as const)
));
const genericTags = new Set(["웹툰", "영상", "OST", ""]);

export function seriesTagLabel(tag: string) {
  return byTag.get(tag)?.label ?? tag;
}

function rawSeriesKey(story: StoryListItem) {
  if (story.openYear === "캐릭터 스토리") return story.openYear;
  return parseHashTags(story.hashTagSubject)
    .find((tag) => !genericTags.has(tag));
}

export function seriesLabel(story: StoryListItem): string | null {
  const tag = rawSeriesKey(story);
  return tag ? seriesTagLabel(tag) : null;
}

export function seriesForStory(story: StoryListItem) {
  const tag = rawSeriesKey(story);
  if (!tag) return { id: "기타", label: "기타", representativeId: null };
  return byTag.get(tag) ?? { id: "tag-" + encodeURIComponent(tag), label: tag, representativeId: null };
}

export interface StorySeries {
  id: string;
  label: string;
  episodes: StoryListItem[];
  representative: StoryListItem;
}

export function getStorySeries(stories: StoryListItem[]): StorySeries[] {
  const groups = new Map<string, StorySeries>();
  for (const story of stories) {
    const { id, label, representativeId } = seriesForStory(story);
    const group = groups.get(id);
    if (!group) {
      groups.set(id, { id, label, representative: story, episodes: [story] });
      continue;
    }
    group.episodes.push(story);
    // 신작 등 지정 회차가 없는 경우에도 전체 목록에서 가장 작은 회차 ID를 사용한다.
    if (story.id === representativeId ||
        (group.representative.id !== representativeId && story.id < group.representative.id)) {
      group.representative = story;
    }
  }
  for (const { episodes } of groups.values()) episodes.sort(compareEpisodes);
  return Array.from(groups.values());
}

export function episodeTitleInSeries(subject: string, label: string): string {
  const parts = subject.match(/^(.+?)\s*[-–—]\s*(.+)$/)
    ?? subject.match(/^(.+?)\s+(\d+화(?:\s.*)?)$/);
  if (!parts) return subject;

  // 원본 제목은 같은 시리즈도 띄어쓰기와 콜론 표기가 다르다.
  if (normalizeStoryText(parts[1]) !== normalizeStoryText(label)) return subject;
  return parts[2].replace(/\s+[-–—]$/, "").trim() || subject;
}
