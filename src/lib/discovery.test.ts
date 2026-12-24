import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import snapshot from "../data/stories.json";
import { additionalCast, getCharacters, getRelatedWorks, matchingWork, resolveCatalogSearch } from "./discovery";
import { characterGuides, displayName, findCharacterNames, roster, searchCharacterGuides, selectCharacterGuide } from "./character-guides";
import { npcPortraits } from "./npc-portraits";
import { getReadingOrder, previewScene, getStorySeries } from "./series";
import { filterStories, getSeasonReading, getReadingQueue, getSeriesCards, groupByYear, splitEpisodeQuery } from "./story-selectors";
import { homeQuery, parseHomeFilters, readingPath } from "./list-navigation";
import { createReadingBackup, mergeReadingEntries, parseReadingBackup } from "./reading-backup";

const stories = snapshot.map((story) => ({ ...story, hasImages: !!story.images.length }));
const works = getStorySeries(stories);
const search = (query: string, yearFilter = "all") => filterStories({
  ...resolveCatalogSearch(stories, query), yearFilter, seriesFilter: "all", unreadOnly: false,
  continueOnly: false, bookmarkOnly: false, ready: true, readIds: new Set(),
  bookmarkIds: new Set(), progress: new Map(),
});

describe("독자의 작품 탐색", () => {
  it("모든 게시글을 형식에 상관없이 한 시리즈에서 한 편씩 센다", () => {
    const cards = getSeriesCards({ series: works, filtered: stories, readIds: new Set(), sort: "asc" });
    const ids = cards.flatMap((card) => card.matches.map((post) => post.id));
    expect(new Set(ids).size).toBe(stories.length);
    expect(cards.reduce((sum, card) => sum + card.totalCount, 0)).toBe(stories.length);
    expect(cards.find((card) => card.label === "캐릭터 스토리")?.totalCount).toBe(4);
  });

  it("시즌 1 에필로그 두 편 이후 라라 1화로 넘어가며 각 시리즈는 한 번만 등장한다", () => {
    const { first, onward } = getReadingOrder([...works].reverse());
    const order = [...first, ...onward];
    expect(order).toHaveLength(works.length);
    expect(new Set(order).size).toBe(works.length);
    expect(first.at(-1)?.episodes.map(ep => ep.id)).toEqual([181, 180]);
    expect(onward[0].episodes[0].id).toBe(179);
    expect(previewScene(onward[0]).id).toBe(179);
    expect(first.map(previewScene).map(scene => scene.id)).toEqual([238,235,222,216,207,200,191,186,181]);
    order.forEach((work, i) => {
      expect(previewScene(work).thumbnail).toBeTruthy();
      const related = getRelatedWorks(works, work.id);
      expect(related.find(item => item.next)?.adjacentEpisodeId).toBe(order[i+1]?.episodes[0].id);
      expect(related.find(item => !item.next)?.adjacentEpisodeId).toBe(order[i-1]?.episodes.at(-1)?.id);
    });
  });

  it("카오스 정주행은 일곱 작품만 이어주며 일반 시즌 순서를 바꾸지 않는다", () => {
    const route = parseHomeFilters("?route=chaos");
    expect(homeQuery(route)).toBe("?route=chaos");
    expect(readingPath("/stories/186/?start=1", true)).toBe("/stories/186/?start=1&route=chaos");
    const { works: saga, action } = getSeasonReading([...works].reverse(), new Set([182]), new Map(), new Map(), route.route);
    expect(saga.map(work => work.episodes[0].id)).toEqual([237,228,217,208,200,186,242]);
    expect(saga.flatMap(work => work.episodes)).toHaveLength(60);
    expect(action?.story.id).toBe(242);
    saga.forEach((work, i) => {
      const related = getRelatedWorks(works, work.id, true);
      expect(related.find(item => item.next)?.adjacentEpisodeId).toBe(saga[i+1]?.episodes[0].id);
      expect(related.find(item => !item.next)?.adjacentEpisodeId).toBe(saga[i-1]?.episodes.at(-1)?.id);
    });
    expect(getRelatedWorks(works, "카오스-제로").find(work => work.next)?.adjacentEpisodeId).toBe(181);
  });

  it("정주행에서 마지막으로 읽은 회차와 다음 시즌의 진입점을 구분한다", () => {
    const start = getSeasonReading(works, new Set(), new Map(), new Map());
    expect(start.action?.story.id).toBe(238);
    const read = new Set(start.works[1].episodes.map(ep => ep.id));
    const next = getSeasonReading(works, read, new Map(), new Map());
    expect(next.initial).toBe(2);
    expect(next.action?.story.id).toBe(228);
    const resume = getSeasonReading(works, read, new Map([[216, .48]]), new Map([[216, 1]]));
    expect(resume.initial).toBe(3);
    expect(resume.action?.kind).toBe("resume");
    expect(resume.action?.story.id).toBe(216);
    expect(getSeasonReading(works, new Set([182]), new Map(), new Map()).action?.story.id).toBe(181);
    expect(getSeasonReading(works, new Set([181]), new Map(), new Map()).action?.story.id).toBe(180);
    expect(getSeasonReading(works, new Set([180]), new Map(), new Map())).toMatchObject({
      initial: 9, boundary: 9, action: {story: {id: 179}},
    });
    const second = getSeasonReading(works, read, new Map(), new Map(), 2);
    expect(second.works[second.initial].episodes[0].id).toBe(179);
    for (const season of [1,2]) {
      const path = "?season=" + season;
      expect(homeQuery(parseHomeFilters(path))).toBe(path);
    }
  });

  it("제목에서 구분 기호를 생략한 모든 숫자 회차를 찾는다", () => {
    const numbered = stories.filter((story) => /\s+-\s+\d+화\s*$/.test(story.subject));
    expect(numbered.length).toBeGreaterThan(0);
    for (const story of numbered) {
      expect(search(story.subject.replace(" - ", " "))).toContain(story);
    }
    expect(search("1화").some(({ subject }) => /\d1화/.test(subject))).toBe(false);
  });

  it("1화가 11화와 섞이지 않고 대표 표지는 원래 작품의 것을 쓴다", () => {
    for (const query of ["라스트 카오스 1화", "라스트카오스-1화", "라스트 카오스 — 01화"]) {
      const filtered = search(query);
      expect(filtered.map((item) => item.id)).toEqual([242]);
      const result = getSeriesCards({ series: works, filtered, readIds: new Set(), sort: "desc" });
      expect(result[0].representative.id).toBe(256);
    }
    expect(search("라스트 카오스 99화")).toHaveLength(0);
    expect(matchingWork(works, splitEpisodeQuery("라스트 카오스 99화")!.title)?.label).toBe("라스트 카오스");
  });

  it("부분 읽기와 완독에 따라 작품당 한 개의 이어 읽기 링크를 선택한다", () => {
    const at = new Map([[242, 100], [243, 90]]);
    const progress = new Map([[242, 0.04], [243, 0.3]]);
    const partial = getReadingQueue(works, new Set(), progress, at);
    expect(partial).toHaveLength(1);
    expect(partial[0]).toMatchObject({ kind: "resume", story: { id: 242 }, fraction: 0.04 });
    const queue = getReadingQueue(works, new Set([242]), new Map(), at);
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({ kind: "next", story: { id: 243 }, readCount: 1 });
    expect(getReadingQueue(works, new Set(stories.map(({ id }) => id)), progress, at)).toEqual([]);
  });

  it("라라의 영상과 웹툰을 함께 모으고 한 글자 이름은 태그로 구분한다", () => {
    const people = getCharacters(stories);
    const lara = people.find((entry) => entry.name === "라라")!.episodes;
    expect(lara.map((entry) => entry.id)).toEqual(expect.arrayContaining([177, 176, 175, 173, 156]));
    expect(people.find((entry) => entry.name === "R")!.episodes.map(({id}) => id)).toEqual([181, 180, 69, 257, 258, 259]);
    for (const url of ["?page=characters&character=카인", "?page=stories", "?q=카오스&sort=asc"]) {
      const filters = parseHomeFilters(url);
      expect(parseHomeFilters(homeQuery(filters))).toEqual(filters);
    }
  });

  it("캐릭터 스토리를 실제 공개 연도로 찾고 예전 분류 링크도 유지한다", () => {
    const old = search("", "캐릭터 스토리");
    expect(old).toHaveLength(4);
    for (const story of old) {
      const year = story.openDt.slice(0, 4) + "년";
      expect(search("", year)).toContain(story);
      expect(groupByYear([story])[0].label).toBe(year);
    }
  });

  it("한 글자 R은 태그만 찾을 때와 인물의 등장 회차를 찾을 때를 구분한다", () => {
    const tagged = filterStories({
      stories, query: "R", yearFilter: "all", seriesFilter: "all", unreadOnly: false,
      continueOnly: false, bookmarkOnly: false, ready: true, readIds: new Set(),
      bookmarkIds: new Set(), progress: new Map(),
    });
    expect(tagged.map(({ id }) => id).sort()).toEqual([180, 181]);
    expect(search("R").map(({ id }) => id)).toEqual([181, 180, 69, 257, 258, 259]);
  });

  it("첫 공개순은 마키가 실린 2007년 작품부터, 최신순은 마지막 공개작부터 보여준다", () => {
    const all = { series: works, filtered: stories, readIds: new Set<number>() };
    const ordered = getSeriesCards({ ...all, sort: "asc" });
    expect(ordered[0]).toMatchObject({ label: "캐릭터 스토리" });
    expect(ordered[0].matches[0].id).toBe(238);
    expect(ordered.map((card) => card.matches[0].openDt))
      .toEqual(ordered.map((card) => card.matches[0].openDt).sort());
    const latest = getSeriesCards({ ...all, sort: "desc" });
    expect(latest[0].latestDt).toBe(stories.map((story) => story.openDt).sort().at(-1));
  });

  it("도감에서 바로 읽을 수 있는 인물 소개를 제공한다", () => {
    const names = searchCharacterGuides("").map(({ name }) => name);
    expect(names).toContain("닥터헬");
    for (const name of names) {
      const entry = characterGuides[name]!;
      expect(entry.summary.some((part) => typeof part === "string" && part.trim())).toBe(true);
      if (!entry.npcGroup) {
        expect(entry.officialUrl).toMatch(/^https:\/\/tr\.rhaon\.co\.kr\/guides\/character\/\d+$/);
        expect(entry.profile?.birthday).toMatch(/^\d{1,2}월 \d{1,2}일$/);
        expect(entry.portrait?.image).toMatch(/^https:/);
      }
    }
    expect(characterGuides.라라?.profile).toMatchObject({ age: "13살", birthday: "1월 31일" });
    expect(characterGuides.라라?.officialUrl).toBe("https://tr.rhaon.co.kr/guides/character/62");
  });

  it("공식 소개에 없는 값과 조건이 붙은 나이를 구분한다", () => {
    expect(characterGuides.하랑?.profile?.age).toBe("살아있을 때 22살");
    expect(characterGuides.하랑?.profile?.bloodType).toBe("까먹음");
    expect(characterGuides.자브?.profile?.height).toBeUndefined();
    expect(characterGuides.자브?.profile?.weight).toBeUndefined();
    expect(characterGuides.셀리아?.profile?.height).toBe("172cm");
    expect(characterGuides.카인?.profile?.age).toBeUndefined();
    expect(characterGuides.베라?.profile?.bloodType).toBeUndefined();
    expect(characterGuides.R?.profile?.bloodType).toBe("없음");
    expect(characterGuides.닥터헬?.profile).toBeUndefined();
  });

  it("관련 회차가 없어도 공식 인물 전원을 출시 순서로, NPC는 그 다음에 표시한다", () => {
    const expected = [
      "초원", "밍밍", "리나", "빅보", "DnD", "나르시스", "마키", "러프", "바다", "카이", "유키", "쿠로",
      "아벨", "하루", "베라", "손오공", "히든러프", "시호", "루시", "미호", "R", "하랑", "라라",
      "엘림스 스마일", "카인", "연오", "블러디 베라", "시오넬", "로로아", "담연", "셀리아", "클로에",
      "시드", "티티", "자브", "세라피스",
    ];
    const all = searchCharacterGuides("");
    expect(all.slice(0, expected.length).map(({ name }) => displayName(name))).toEqual(expected);
    expect(all.slice(expected.length).every(({ name }) => characterGuides[name]?.npcGroup)).toBe(true);
    expect(new Set(all.map(({ name }) => name)).size).toBe(all.length);
    expect(new Set(roster.flatMap((p) => p.officialUrl || [])).size).toBe(expected.length);
    expect(parseHomeFilters("?page=characters").character).toBeUndefined();
    for (const entry of roster) {
      expect(findCharacterNames(entry.label)).toEqual([entry.name]);
      for (const part of entry.summary) {
        if (typeof part !== "string") expect(characterGuides[part.character]?.officialUrl).toBeTruthy();
      }
    }
  });

  it("NPC 초상화는 실제 파일과 일치하고, 별칭으로 선택해도 같은 그림을 쓴다", () => {
    const files = readdirSync("public/npc").filter((file) => file.endsWith(".webp"));
    expect(Object.values(npcPortraits).map((slug) => slug + ".webp").sort()).toEqual(files.sort());
    for (const [name, slug] of Object.entries(npcPortraits)) {
      const guide = characterGuides[name];
      expect(guide?.npcGroup, name).toBeTruthy();
      const image = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/npc/${slug}.webp`;
      expect(guide?.portrait).toEqual({ icon: image, image });
    }
    expect(selectCharacterGuide(roster, "아슈")?.portrait?.icon).toMatch(/\/npc\/dr-hell\.webp$/);
  });

  it("본문에서 찾은 인물과 별칭은 각각 실제 회차와 하나의 프로필로 연결된다", () => {
    const ids = new Set(stories.map((entry) => entry.id));
    for (const [id, names] of Object.entries(additionalCast)) {
      expect(ids.has(Number(id)), id).toBe(true);
      expect(new Set(names).size, id).toBe(names.length);
      for (const name of names) expect(characterGuides[name]?.name, id).toBe(name);
    }
    for (const { aliases, name } of roster) {
      for (const alias of aliases ?? []) expect(findCharacterNames(alias)).toEqual([name]);
    }
  });

  it("인물 이름과 별칭 검색은 회차 검색과 구분한다", () => {
    expect(findCharacterNames("#히든 러프")).toEqual(["히든러프"]);
    expect(findCharacterNames("러프")).toEqual(["러프"]);
    expect(findCharacterNames("베라")).toEqual(["베라"]);
    expect(findCharacterNames("아슈")).toEqual(["닥터헬"]);
    expect(findCharacterNames("엘림스 스마일")).toEqual(["엘림스"]);
    expect(findCharacterNames("손오공")).toEqual(["오공"]);
    expect(findCharacterNames("알")).toEqual(["R"]);
    expect(findCharacterNames("dnd")).toEqual(["DnD"]);
    expect(findCharacterNames("테일즈 드림")).toEqual([]);
    expect(getCharacters([], { names: findCharacterNames("세라피스") })).toEqual([{ name: "세라피스", episodes: [] }]);
    expect(getCharacters([], { requireEpisodes: true })).toEqual([]);
  });

  it("도감은 게시글 데이터 없이 이름과 별칭으로 인물만 찾고 발매순을 지킨다", () => {
    const names = (q: string) => searchCharacterGuides(q).map(({ label }) => label);
    expect(searchCharacterGuides("   ")).toBe(roster);
    expect(names("라라")).toEqual(["라라"]);
    expect(names("세라피스")).toEqual(["세라피스"]);
    expect(names("아슈")).toEqual(["닥터헬"]);
    expect(names("디앤디")).toEqual(["DnD"]);
    expect(names("카")).toContain("카이");
    expect(names("러프")).toEqual(["러프"]);
    expect(names("라스트 카오스")).toEqual([]);
    expect(names("라라의 이야기")).toEqual([]);
    for (const person of searchCharacterGuides("")) {
      expect(person).not.toHaveProperty("episodes");
    }
  });

  it("도감에서는 검색 범위 안의 인물을 바로 선택하고, 지정한 인물이 없으면 첫 인물을 보여 준다", () => {
    expect(selectCharacterGuide(roster)?.label).toBe("초원");
    expect(selectCharacterGuide(roster, "엘림스 스마일")?.name).toBe("엘림스");
    expect(selectCharacterGuide(roster, "아슈")?.label).toBe("닥터헬");
    const filtered = searchCharacterGuides("앙리");
    expect(selectCharacterGuide(filtered, "앙리 3세")?.label).toBe("앙리 3세");
    expect(selectCharacterGuide(filtered, "라라")?.label).toBe("앙리 1세");
    expect(selectCharacterGuide([], "초원")).toBeUndefined();
  });

  it("홈과 회차 검색도 본문에서 확인한 배역과 별칭을 반영한다", () => {
    const people = getCharacters(stories);
    for (const { name, label, aliases } of roster) {
      const episodes = people.find((person) => person.name === name)!.episodes;
      if (!episodes.length) continue;
      for (const query of [name, label, ...(aliases ?? [])]) {
        expect(search(query).map((ep) => ep.id), query).toEqual(episodes.map((ep) => ep.id));
      }
    }
    expect(search("자브").map((s) => s.id)).toContain(259);
    expect(search("러프").map((s) => s.id)).not.toContain(239);
    expect(search("아슈", "2007년")).toHaveLength(0);
  });

  it("회차 없는 프로필과 부분 이름 검색이 작품명이나 읽기 필터를 덮어쓰지 않는다", () => {
    expect(resolveCatalogSearch(stories, "세라피스")).toMatchObject({ names: ["세라피스"], query: "세라피스" });
    expect(search("세라피스")).toEqual([]);
    expect(search("판도라").map(({ id }) => id)).toEqual([195]);
    expect(getCharacters(stories, { names: ["판도라"] })[0].episodes).toEqual([]);
    expect(resolveCatalogSearch(stories, "카").query).toBe("카");
    expect(resolveCatalogSearch([], "아슈").stories).toEqual([]);
  });

  it("작품이나 연도 필터를 적용하면 남은 회차에 연결된 인물만 반환한다", () => {
    const find = (id: number) => getCharacters(stories.filter((story) => story.id === id), { requireEpisodes: true })
      .map(({ name }) => name);
    expect(find(137)).toEqual(["초원", "아벨"]);
    expect(find(133)).toEqual(expect.arrayContaining(["빌리", "마키", "쿠로"]));
    expect(find(239)).toEqual(["히든러프", "미야"]);
    expect(find(72)).toEqual(["클로에", "도우"]);
    expect(find(186)).toContain("아린");
    expect(find(59)).toEqual(expect.arrayContaining(["시드", "레온하트", "이드리안"]));
    expect(find(91)).toContain("빅보");
    expect(find(259)).toEqual(expect.arrayContaining(["자브", "밍밍", "R"]));
    expect(find(248)).toContain("티티");
    expect(find(148)).toContain("리비 엘");
    expect(find(261)).toEqual(expect.arrayContaining(["미드나잇", "눈"]));
    expect(find(69)).toContain("아델라인");
    expect(find(143)).not.toContain("하루");
  });

  it("닥터헬은 본문에서 언급한 인물의 소개로 연결한다", () => {
    const doctor = characterGuides.닥터헬!;
    expect(doctor.officialUrl).toBeUndefined();
    const refs = doctor.summary.flatMap((part) => typeof part === "string" ? [] : [part.character]);
    expect(refs).toEqual(["카이", "R"]);
    expect(refs.map((name) => characterGuides[name]?.officialUrl)).toEqual([
      "https://tr.rhaon.co.kr/guides/character/50", "https://tr.rhaon.co.kr/guides/character/60",
    ]);
  });

  it("러프와 히든러프의 이야기를 분리한다", () => {
    const people = getCharacters(stories);
    const ids = (name: string) => people.find((entry) => entry.name === name)?.episodes.map((story) => story.id);
    expect(ids("러프")).toContain(241);
    expect(ids("러프")).not.toContain(239);
    expect(ids("히든러프")).toContain(239);
    expect(ids("히든러프")).not.toContain(241);
    expect(ids("러프")).toContain(132);
    expect(ids("히든러프")).toContain(132);
  });

  it("홈과 옛 스토리 링크를 첫 공개순 시리즈 목록으로 통합한다", () => {
    for (const query of ["", "?page=stories", "?page=stories&sort=asc"]) {
      const filters = parseHomeFilters(query);
      expect(filters).toMatchObject({ view: "series", sort: "asc" });
      expect(homeQuery(filters)).toBe("");
    }
    expect(homeQuery(parseHomeFilters("?page=stories&view=episode&sort=desc"))).toBe("?sort=desc&view=episode");
  });

  it("예전 홈 링크는 정렬이나 검색으로 복원하고 다른 검색 조건을 덮어쓰지 않는다", () => {
    expect(homeQuery(parseHomeFilters("?shelf=recent"))).toBe("?sort=desc");
    expect(parseHomeFilters("?shelf=chaos")).toEqual(parseHomeFilters("?q=카오스&sort=asc"));
    expect(homeQuery(parseHomeFilters("?shelf=chaos&q=R"))).toBe("?q=R");
  });

  it("카오스 제로가 라스트 카오스로 건너뛰지 않고 에필로그와 아카데미로 연결된다", () => {
    expect(getRelatedWorks(works, "카오스-제로").find(work => work.next)?.id).toBe("시즌1-에필로그");
    expect(getRelatedWorks(works, "시즌1-에필로그").find(work => work.next)).toMatchObject({
      caption: "시즌 2 시작", adjacentEpisodeId: 179,
    });
    expect(getRelatedWorks(works, "라스트-카오스").map(entry => entry.id)).toEqual(["데저트-킹덤", "DashJump"]);
  });

  it("예전 즐겨찾기와 작품 찜, 책갈피를 별개로 백업하고 복원한다", () => {
    const old = { id: 256, readAt: 0, favoritedAt: 20 };
    const added = { id: 256, readAt: 0, seriesFavoritedAt: 100, bookmarkedAt: 200 };
    const backup = parseReadingBackup(JSON.stringify(createReadingBackup([added])));
    expect(mergeReadingEntries([old], backup.entries)).toEqual([{ ...old, ...added }]);
  });
});
