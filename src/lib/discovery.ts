import { parseHashTags } from "./format";
import { compareEpisodes, normalizeStoryText, type StorySeries } from "./series";
import type { StoryListItem } from "./types";
import { roster } from "./character-guides";

// 태그에 없는 인물은 제목이나 본문에서 확인한 회차만 번호로 연결한다.
// 관련 회차에는 인물의 과거나 대회 명단도 포함한다. 비슷한 이름은 부분 문자열로 매칭하지 않는다.
const dashJump = ["하랑", "카이", "R", "시오넬", "히든러프"];
export const additionalCast: Record<number, string[]> = {
  // 테일즈 아틀리에, DashJump
  265: ["눈", "미드나잇", "리나", "라라", "엘림스"],
  263: ["눈", "미드나잇", "리나", "아벨", "바다"], 262: ["눈", "미드나잇", "리나", "바다"],
  261: ["눈", "미드나잇", "리나", "러프", "라라", "바다", "아벨"], 260: ["리나", "라라", "아벨"],
  // 3화의 엔딩 뒤 애니멀 빌리지에서 밍밍과 자브가 만난다.
  259: [...dashJump, "엘림스", "밍밍", "자브"], 258: [...dashJump, "라라"],
  257: [...dashJump, "라라", "밍밍", "DnD", "닥터헬", "러프", "앙리 3세"],
  // 라스트 카오스
  256: ["현자 이든", "티티", "하루"], 255: ["현자 이든", "카이", "티티", "하루"],
  254: ["현자 이든", "티티", "하루"], 253: ["현자 이든", "아린", "하루"],
  252: ["가브리엘", "티티", "하루", "아린"], 251: ["가브리엘", "현자 이든", "티티", "하루"],
  250: ["가브리엘", "현자 이든", "아린"], 249: ["티티", "아린"], 248: ["현자 이든", "티티", "하루"],
  247: ["아린", "현자 이든"], 246: ["아린"], 245: ["카이", "하루"], 244: ["하루"],
  227: ["하루"], 233: ["카이"], 239: ["미야"], 225: ["문어아빠"],
  221: ["현자 이든"], 207: ["현자 이든"], 200: ["아누비스"],
  194: ["수호신장"], 193: ["수호신장"],
  186: ["현자 이든", "앙리 1세", "앙리 2세", "아린", "닥터헬"],
  // 언더월드
  153: ["하랑", "아누비스", "카인", "라라", "아벨", "시호", "베라", "리비 엘"],
  148: ["아벨", "베라", "리비 엘", "카인", "아누비스"], 147: ["베라"],
  145: ["베라", "아벨", "리비 엘", "아누비스", "카인"],
  143: ["카인", "리비 엘", "베라", "아벨", "현자 이든", "카이"],
  // 테일즈 드림
  142: ["앙리 3세"], 141: ["앙리 3세", "라라"], 139: ["앙리 3세"],
  138: ["연오", "베라", "DnD", "라라", "미호", "히든러프", "시호", "하랑", "카이", "아벨"],
  137: ["초원", "아벨"], 136: ["루시"], 135: ["하루"], 134: ["리나", "미호"],
  133: ["마키", "빌리", "쿠로", "러프"], 132: ["러프", "히든러프"],
  131: ["미호", "시호", "바다"], 130: ["DnD"], 129: ["밍밍"], 128: ["러프", "바다"],
  127: ["카이"], 126: ["나르시스", "아벨"], 125: ["유키", "연오"], 124: ["카이", "엘림스"],
  123: ["바다"], 122: ["앙리 3세"], 121: ["밍밍", "초원"], 120: ["밍밍", "초원"],
  119: ["히든러프", "베라"],
  // 감정의 제도, 이클립스, 로로아의 여행일기
  118: ["라라", "카인", "아누비스"], 117: ["현자 이든", "앙리 3세"], 116: ["네레이드"],
  106: ["하랑", "마고신", "염라대왕", "연오"], 104: ["카인", "아누비스"],
  101: ["슈슈"], 98: ["슈슈"], 97: ["슈슈"],
  // 저승컴퍼니 1화의 부서 배치표와 2화 팀장 회의
  91: ["시호", "밍밍", "미호", "하루", "빅보", "바다", "카인", "라라", "연오", "오공", "루시",
    "카이", "엘림스", "나르시스", "히든러프", "쿠로", "하랑", "로로아", "시오넬", "아벨", "DnD",
    "러프", "염라대왕", "마고신"],
  90: ["연오", "하랑", "하루", "엘림스", "시오넬", "유키"],
  // 차원관리국, 바우나비 아일랜드
  84: ["러프", "베라", "시호"], 81: ["레브", "셀리아", "시호"],
  74: ["아벨", "시오넬", "베라", "카이", "셀리아", "엘림스"],
  73: ["뽀삐", "태비", "시호"], 72: ["클로에", "도우"],
  // 도화연가, 데저트 킹덤
  64: ["서화연", "백도하", "연오"], 63: ["서화연", "백도하"],
  62: ["서화연", "백도하", "마키", "연오", "미호", "시호", "시오넬", "나르시스", "하랑", "라라"],
  61: ["서화연", "백도하"],
  60: ["오공", "베라"],
  59: ["오공", "슈슈", "시드", "이드리안", "레온하트", "나르시스", "미호", "셀리아"],
  58: ["엘림스", "마키", "빌리", "루나"], 57: ["옥황상제", "이드리안", "베라"],
  56: ["오공", "마키", "시드", "이드리안", "빌리", "클로에", "초원", "밍밍", "나르시스", "슈슈"],
  69: ["시드", "이드리안", "아델라인", "레온하트", "베라", "오공", "클로에", "카이", "R",
    "셀리아", "라라", "사브리나", "마키"],
};

const identities = roster.map(({ name, label, aliases = [] }) => ({
  name, keys: [name, label, ...aliases].map(normalizeStoryText),
}));

export function findCharacterNames(query: string, exactOnly = false) {
  const term = normalizeStoryText(query.trim().replace(/^#/, ""));
  if (!term) return [];
  const exact = identities.find(({ keys }) => keys.includes(term));
  if (exact) return [exact.name];
  if (exactOnly) return [];
  return identities.filter(({ keys }) => keys.some((key) => key.includes(term))).map(({ name }) => name);
}

// 홈에서도 정확한 이름과 별칭은 프로필과 같은 회차를 찾는다.
// 부분 검색은 시리즈·회차에서 제목을, 인물 목록에서는 이름을 우선한다.
export function resolveCatalogSearch(stories: StoryListItem[], query: string, byCharacter: boolean) {
  const names = findCharacterNames(query, !byCharacter);
  if (!names.length) return { stories, query, names };
  if (byCharacter) return { stories, query: "", names };
  const episodes = getCharacters(stories, { names }).flatMap((person) => person.episodes);
  // 등장 기록이 없는 '판도라'도 '판도라의 시호'라는 제목으로는 찾을 수 있다.
  if (!episodes.length) return { stories, query, names };
  return { stories: episodes, query: "", names };
}

export function getCharacters(stories: StoryListItem[], options: { names?: string[]; requireEpisodes?: boolean } = {}) {
  const entries = stories.map((story) => ({
    story, names: new Set([...parseHashTags(story.hashTagSubject), ...(additionalCast[story.id] ?? [])]),
  }));
  return roster.flatMap(({ name, label }) => {
    if (options.names?.length && !options.names.includes(name)) return [];
    const episodes = entries.filter(({ names }) => names.has(name) || names.has(label))
      .map(({ story }) => story).sort(compareEpisodes);
    if (options.requireEpisodes && !episodes.length) return [];
    return [{ name, episodes }];
  });
}

export function getRelatedWorks(works: StorySeries[], id: string) {
  const ordered = [...works].sort((a, b) => compareEpisodes(a.episodes[0], b.episodes[0]));
  const current = ordered.find((work) => work.id === id);
  if (!current) return [];
  const chaos = current.label.includes("카오스");
  const group = chaos ? ordered.filter((work) => work.label.includes("카오스")) : ordered;
  const index = group.indexOf(current);
  return [group[index - 1], group[index + 1]].flatMap((work) => work ? [{
    id: work.id, label: work.label, cover: work.representative.thumbnail,
    next: work === group[index + 1],
    caption: (work === group[index - 1] ? "이전" : "다음") + (chaos ? " 카오스 작품" : " 공개작"),
  }] : []);
}

export function matchingWork(works: StorySeries[], title: string) {
  return title && works.find(({ label }) => normalizeStoryText(label) === normalizeStoryText(title)) || null;
}
