import profiles from "../data/character-profiles.json";
import { normalizeStoryText } from "./series";
import { npcGroups } from "./npc-guides";
import { npcPortraits } from "./npc-portraits";

type Profile = {
  role?: string;
  age?: string;
  birthday: string;
  height?: string;
  weight?: string;
  mbti: string;
  bloodType?: string;
};

export type CharacterGuide = {
  name: string;
  label: string;
  summary: (string | { character: string; text?: string })[];
  catchPhrase?: string;
  portrait?: { icon: string; image: string };
  profile?: Profile;
  officialUrl?: string;
  npcGroup?: string;
  aliases?: string[];
};

// 기존 캐릭터 주소와 웹툰 태그에 쓰인 약칭을 유지한다.
const storyNames: Record<string, string> = { "손오공": "오공", "엘림스 스마일": "엘림스" };
const aliases: Record<string, string[]> = {
  리나: ["리나 미쉘"], DnD: ["디앤디"], 아벨: ["아벨 레인울프"], 베라: ["베라 바피르"],
  R: ["알", "인조인간 R"], 시드: ["시그문드 오시아스"],
  자브: ["시고르자브", "테오도르 발몽 드 리카르도 시고르자브 4세"],
};

function known(value: string) {
  return value && value !== "?" ? value : undefined;
}

// https://tr.rhaon.co.kr/guides/character 의 공개 프로필을 출시 순으로 보관한다.
// 홈페이지의 분류 및 표시 순서와 무관하게 스토리 캐릭터도 같은 목록에 넣는다.
const playable = profiles.map((p): CharacterGuide => {
  const name = storyNames[p.characterNm] ?? p.characterNm;
  return {
    name, label: p.characterNm, aliases: aliases[name],
    summary: [p.comments], catchPhrase: p.catchPhrase,
    portrait: { icon: p.squareImageUrl, image: p.mainImageUrl },
    profile: {
      role: known(p.job), age: known(p.ageInfo), birthday: p.birthDayInfo,
      height: known(p.height), weight: known(p.weight), mbti: p.mbti, bloodType: known(p.bloodType),
    },
    officialUrl: "https://tr.rhaon.co.kr/guides/character/" + p.id,
  };
});

const npcs = Object.entries(npcGroups).flatMap(([npcGroup, group]) =>
  group.map(({ name, summary, aliases }): CharacterGuide => {
    const file = npcPortraits[name];
    const image = file && `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/npc/${file}.webp`;
    return {
      name, label: name, npcGroup, aliases, summary: typeof summary === "string" ? [summary] : summary,
      portrait: image ? { icon: image, image } : undefined,
    };
  }),
);

export const roster = [...playable, ...npcs];
export const characterGuides: Partial<Record<string, CharacterGuide>> = Object.fromEntries(
  roster.map((guide) => [guide.name, guide]),
);

export function displayName(name: string) {
  return characterGuides[name]?.label ?? name;
}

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

export function searchCharacterGuides(query: string) {
  if (!query.trim()) return roster;
  const names = new Set(findCharacterNames(query));
  return roster.filter(({ name }) => names.has(name));
}

export function selectCharacterGuide(choices: CharacterGuide[], requested?: string): CharacterGuide | undefined {
  const selected = requested && findCharacterNames(requested, true)[0];
  return choices.find(({ name }) => name === selected) ?? choices[0];
}
