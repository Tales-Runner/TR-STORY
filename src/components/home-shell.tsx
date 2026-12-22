"use client";

import { useReadingEntry } from "@/lib/use-reading-entry";

import { useMemo, useState, useEffect, useRef } from "react";
import Link from "next/link";
import dataMeta from "@/data/data-meta.json";
import {
  formatISODate,
} from "@/lib/format";
import type { StoryListItem } from "@/lib/types";
import { useReadStatus } from "@/lib/use-read-status";
import { getStorySeries, seriesLabel } from "@/lib/series";
import {
  filterStories,
  getReadingQueue,
  splitEpisodeQuery,
  getSeriesCards,
  getSeriesChoices,
  getSeriesCounts,
  getSeriesReadCounts,
  groupByYear,
  groupVisibleStories,
  type SeriesCardData,
} from "@/lib/story-selectors";
import { ContinueReading, Spotlight } from "./discovery";
import { CharacterIntro, CharacterShelf } from "./character-shelf";
import { findCharacterNames, getCharacters, matchingWork, resolveCatalogSearch } from "@/lib/discovery";
import { displayName } from "@/lib/character-guides";
import { seriesPath } from "@/lib/series-pages";
import { LibraryNav } from "./library-nav";
import { useHomeFilters } from "@/lib/use-home-filters";
import { homeQuery, parseHomeFilters, readListReturn, rememberList } from "@/lib/list-navigation";
import {
  FilterSelect,
  SortSelect,
  SeriesCard,
  StoryRow,
} from "./home-shell-parts";

/** 무한 스크롤 페이지 크기 — 모바일 첫 화면에 ~2~3 줄이 보이도록. */
const PAGE_SIZE = 12;
const STATUS_LABELS = { all: "", continue: "이어 읽기", unread: "안 읽음", bookmark: "책갈피" } as const;

export function HomeShell({ stories }: { stories: StoryListItem[] }) {
  const { filters, update, loaded: filtersLoaded } = useHomeFilters();
  const { q, year: yearFilter, series: seriesFilter, sort, view } = filters;
  const current = filters.page ?? "stories";
  const [showFilters, setShowFilters] = useState(false);
  const { readIds, bookmarkIds, progress, lastReadAt, ready, storageError, toggleBookmark } = useReadStatus();
  const position = current === "characters" ? 2 : view === "series" ? 0 : 1;
  const entryRef = useReadingEntry<HTMLElement>("library", filtersLoaded && ready ? current + view : null, position);
  const series = useMemo(() => getStorySeries(stories), [stories]);
  const queue = useMemo(() => getReadingQueue(series, readIds, progress, lastReadAt),
    [series, readIds, progress, lastReadAt]);
  const seriesCounts = useMemo(() => getSeriesCounts(stories), [stories]);
  const seriesReadCounts = useMemo(() => getSeriesReadCounts(stories, readIds), [stories, readIds]);
  const seriesChoices = useMemo(() => getSeriesChoices(stories), [stories]);
  const yearChoices = useMemo(() => groupByYear(stories).map((group) => group.label)
    .filter((label) => /^\d{4}/.test(label)), [stories]);

  const byCharacter = current === "characters";
  const { names: named, query: storyQuery, stories: candidates } = useMemo(() => resolveCatalogSearch(
    filters.status === "continue" ? queue.map((item) => item.story) : stories, q, byCharacter
  ), [byCharacter, q, filters.status, queue, stories]);
  const filtered = useMemo(() => filterStories({
    stories: candidates,
    yearFilter, seriesFilter, query: storyQuery, unreadOnly: filters.status === "unread", continueOnly: false,
    bookmarkOnly: filters.status === "bookmark", ready, readIds, bookmarkIds, progress,
  }), [candidates, filters.status, yearFilter, seriesFilter, storyQuery, ready, readIds, bookmarkIds, progress]);
  const seriesCards = useMemo<SeriesCardData[]>(
    () => getSeriesCards({ series, filtered, readIds, sort }), [series, filtered, readIds, sort]);
  const requested = splitEpisodeQuery(q);
  const activeConditions = [yearFilter !== "all" && yearFilter, seriesFilter !== "all" && seriesFilter,
    STATUS_LABELS[filters.status]].filter(Boolean);
  const browsing = !q && !activeConditions.length;
  const profileOnly = !byCharacter && named.length === 1 && !!storyQuery && !activeConditions.length;
  const alternative = requested && !filtered.length && !activeConditions.length && matchingWork(series, requested.title);

  const requireEpisodes = activeConditions.length > 0 || !!storyQuery.trim();
  const choices = useMemo(() => byCharacter ? getCharacters(filtered, { names: named, requireEpisodes }) : [],
    [byCharacter, filtered, named, requireEpisodes]);
  const selected = filters.character && findCharacterNames(filters.character)[0];
  const character = choices.find(({ name }) => name === selected) ?? choices[0];
  const details = useRef<HTMLElement>(null);
  const display = byCharacter ? "characters" : view;
  const catalog = useRef<HTMLDivElement>(null);

  function showCharacters() {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    catalog.current?.scrollIntoView({ block: "start", behavior: reduced ? "instant" : "smooth" });
  }

  function selectCharacter(name: string) {
    update({ character: name }, true);
    requestAnimationFrame(() => {
      const target = details.current;
      if (!target) return;
      const top = target.getBoundingClientRect().top;
      const mobile = window.matchMedia("(max-width: 759px)").matches;
      if (mobile || top < 0 || top > window.innerHeight / 2) {
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: "start" });
      }
    });
  }

  function changeView(next: "series" | "episode" | "characters") {
    if (next === display) return;
    if (next === "characters") {
      update({ page: "characters" }, true);
      showCharacters();
    } else update({ page: undefined, view: next }, true);
  }

  function go(href: string) {
    const next = parseHomeFilters(href.slice(1));
    update({ page: undefined, character: undefined, ...next }, true);
    setShowFilters(false);
    window.scrollTo(0, 0);
  }
  function search(value: string) {
    update({ q: value });
    if (byCharacter && !value) requestAnimationFrame(showCharacters);
    else window.scrollTo(0, 0);
  }
  // ── Infinite scroll (회차 뷰 전용) ──────────────────────────────────
  // 필터 결과 중 PAGE_SIZE 씩 증가시키며 노출. 필터/검색이 바뀌면 visibleCount 를
  // 다시 PAGE_SIZE 로 리셋한다 (다른 필터 결과를 끝까지 펼친 상태에서 위에 머무
  // 르면 어색하므로). render-phase setState 로 동기화 (effect 한 프레임 늦으면
  // 이전 필터 카드들이 잠깐 깜빡임).
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [prevFilterKey, setPrevFilterKey] = useState("");
  const filterKey = homeQuery(filters);
  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey);
    setVisibleCount(PAGE_SIZE);
  }

  // 시리즈 뷰에서는 28개 안팎이라 페이징이 의미 없음 — 회차 뷰일 때만 hasMore.
  const hasMore = current === "stories" && view === "episode" && visibleCount < filtered.length;
  const sentinelRef = useRef<HTMLDivElement>(null);
  // 화면이 큰 경우 다음 묶음이 곧바로 보일 수 있어 매번 다시 관찰한다.
  useEffect(() => {
    if (!hasMore) return;
    const el = sentinelRef.current;
    if (!el || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setVisibleCount((v) => v + PAGE_SIZE);
      },
      { rootMargin: "400px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, visibleCount]);

  const groups = useMemo(() => {
    return groupVisibleStories(filtered, sort, visibleCount);
  }, [filtered, sort, visibleCount]);

  useEffect(() => {
    if (!filtersLoaded) return;
    const saved = readListReturn(true);
    if (saved?.href === window.location.pathname + window.location.search) {
      // Restore the expanded episode list before its scroll offset.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setVisibleCount(Math.max(PAGE_SIZE, Math.min(stories.length, saved.visibleCount)));
    }
  }, [filtersLoaded, stories.length]);

  const restoredList = useRef(false);
  useEffect(() => {
    if (!filtersLoaded || !ready || restoredList.current) return;
    const saved = readListReturn(true);
    if (!saved || saved.href !== window.location.pathname + window.location.search) {
      if (byCharacter) {
        const target = filters.character && window.matchMedia("(max-width: 759px)").matches
          ? details.current : catalog.current;
        target?.scrollIntoView({ block: "start", behavior: "instant" });
      }
      restoredList.current = true;
      return;
    }
    if (!byCharacter && view === "episode" && visibleCount < Math.min(filtered.length, saved.visibleCount)) return;
    const frame = requestAnimationFrame(() => {
      window.scrollTo(0, saved.scrollY);
      restoredList.current = true;
    });
    return () => cancelAnimationFrame(frame);
  }, [filtersLoaded, ready, visibleCount, filtered.length, view, byCharacter, filters.character]);

  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  function row(story: StoryListItem) {
    const label = seriesLabel(story);
    return <li key={story.id}><StoryRow story={story} read={readIds.has(story.id)}
      bookmark={bookmarkIds.has(story.id)} progress={progress.get(story.id) ?? 0} seriesLabel={label}
      seriesRead={seriesReadCounts.get(label ?? "") ?? 0} seriesTotal={seriesCounts.get(label ?? "") ?? 0}
      onToggleBookmark={() => void toggleBookmark(story.id)} /></li>;
  }

  return <div className="story-home pb-12"
    onClickCapture={(event) => {
      const href = (event.target as Element).closest("a")?.getAttribute("href");
      if (href?.startsWith(basePath + "/stories/") || href?.startsWith(basePath + "/series/")) rememberList(visibleCount);
    }}>
    <LibraryNav current="stories" onSelect={go} query={q} onSearch={search} />
    <main ref={entryRef} className="shelf-main">
      {storageError && <p role="alert" className="my-3 text-sm">{storageError}</p>}
      <h1 className="sr-only">{q ? "검색 결과" : "테런 스토리"}</h1>
      {!q && <>
        <Spotlight series={series} queue={queue} />
        <ContinueReading queue={queue} />
      </>}
      <div ref={catalog} id="story-catalog" className="catalog-tools">
        <div className="view-switch" role="group" aria-label="목록 보기">
          <button type="button" aria-pressed={display === "series"} onClick={() => changeView("series")}>시리즈</button>
          <button type="button" aria-pressed={display === "episode"} onClick={() => changeView("episode")}>회차</button>
          <button type="button" aria-pressed={byCharacter} onClick={() => changeView("characters")}
            aria-label="캐릭터별 이야기">캐릭터<span>별 이야기</span></button>
        </div>
        <div className="shelf-gallery-tools">
          {!byCharacter && <SortSelect series={display === "series"} sort={sort} onChange={(sort) => update({ sort })} />}
          <button type="button" className="shelf-filter" aria-expanded={showFilters} aria-controls="home-filters"
            title="필터" aria-label="필터" data-applied={!!activeConditions.length || undefined}
            onClick={() => setShowFilters(!showFilters)}>
            <svg width="20" height="20" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" fill="none" aria-hidden="true">
              <path d="M1 5h3m4 0h7M1 11h7m4 0h3"/><circle cx="6" cy="5" r="2"/><circle cx="10" cy="11" r="2"/>
            </svg>
          </button>
        </div>
      </div>
      <span className="sr-only" role="status">{byCharacter ? "캐릭터 " + choices.length + "명" :
        "시리즈 " + seriesCards.length + "개, 회차 " + filtered.length + "편"}</span>
      <div id="home-filters" hidden={!showFilters}>
        <div className="shelf-filter-fields">
          <FilterSelect
            value={yearFilter}
            onChange={(year) => update({ year })}
            ariaLabel="연도"
            options={[
              { value: "all", label: "전체 연도" },
              ...yearChoices.map((y) => ({ value: y, label: y })),
            ]}
          />
          <FilterSelect
            value={seriesFilter}
            onChange={(series) => update({ series })}
            ariaLabel="시리즈"
            options={[
              { value: "all", label: "전체 시리즈" },
              ...seriesChoices.map((s) => ({ value: s, label: s })),
            ]}
          />
          <div className="shelf-status">
            {(["continue", "unread", "bookmark"] as const).map((value) => (
              <button type="button" key={value} aria-pressed={filters.status === value}
                onClick={() => update({ status: filters.status === value ? "all" : value })}>
                {STATUS_LABELS[value]}
              </button>
            ))}
          </div>
        </div>
      </div>
      {!browsing && ((byCharacter ? choices : filtered).length > 0 || activeConditions.length > 0) && <div className="shelf-result">
        <p>
          {activeConditions.length > 0 && <span>{activeConditions.join(", ")}</span>}
          <span aria-hidden="true">{byCharacter ? "캐릭터 " + choices.length + "명" : view === "series" ? `시리즈 ${seriesCards.length}개` : `회차 ${filtered.length}편`}</span>
        </p>
        {profileOnly && <button type="button" onClick={() => changeView("characters")}>
          {displayName(named[0])} 소개 보기
        </button>}
        {activeConditions.length > 0 && <button type="button"
          onClick={() => update({ year: "all", series: "all", status: "all" })}>필터 초기화</button>}
      </div>}
      {byCharacter && character ? <div className="character-library" data-picked={selected === character.name || undefined}>
        {choices.length > 1 && <CharacterShelf choices={choices} selected={character.name} filters={filters}
          onSelect={selectCharacter} />}
        <section ref={details} className="character-results" aria-label="선택한 캐릭터" tabIndex={-1}>
          {choices.length > 1 && <button type="button" className="back-to-characters" onClick={() => {
            const active = document.querySelector<HTMLElement>(".character-browser [aria-current]");
            active?.focus({ preventScroll: true });
            active?.scrollIntoView({ block: "center" });
          }}>캐릭터 목록</button>}
          <CharacterIntro character={character} />
          {character.episodes.length > 0 && <div className="character-stories">
            <div className="related-heading">
              <h2>관련 회차 {character.episodes.length}편</h2>
              {character.episodes.length > 1 && <SortSelect sort={sort} onChange={(sort) => update({ sort })} />}
            </div>
            <ol>{(sort === "asc" ? character.episodes : [...character.episodes].reverse()).map(row)}</ol>
          </div>}
        </section>
      </div> : byCharacter && filtered.length ? <section className="library-empty">
        <h2>조건에 맞는 캐릭터가 없어요</h2>
        <button type="button" className="read-button" onClick={() => changeView("episode")}>회차에서 보기</button>
      </section> : !filtered.length ? <section className="library-empty">
        {profileOnly ? <>
          <h2>아직 연결된 회차가 없어요</h2>
          <button type="button" className="read-button" onClick={() => changeView("characters")}>
            {displayName(named[0])} 소개 보기
          </button>
        </> : alternative ? <>
          <h2>{alternative.label} {requested?.number}화를 찾지 못했어요</h2>
          <p>수록된 {alternative.episodes.length}편에서 회차를 직접 골라보세요.</p>
          <Link href={seriesPath(alternative.id)} prefetch={false}>{alternative.label} 회차 보기</Link>
        </> : <>
          <h2>{q ? "검색 결과가 없어요" : "조건에 맞는 회차가 없어요"}</h2>
          <p>{activeConditions.length ? "필터를 풀고 다시 찾아보세요." : "작품 이름이나 캐릭터 이름으로 검색해 보세요."}</p>
          <button type="button" className="read-button" onClick={() => go("/")}>전체 스토리 보기</button>
        </>}
      </section> : view === "series" ? (
        <ul key={sort} className="shelf-grid sorted-list">{seriesCards.map((data, index) => <li key={data.id}>
          <SeriesCard data={data} priority={index < 3} compact={browsing} reading={queue.find((item) => item.work.id === data.id)}
            direct={!!requested} showMatches={!!requested || data.count < data.totalCount} />
        </li>)}</ul>
      ) : <div key={sort} className="episode-groups sorted-list">{groups.map((group) => (
        <section key={group.label}>
          <h2>{group.label}</h2>
          <ol>{group.items.map(row)}</ol>
        </section>
      ))}</div>}

      {hasMore && (
        <div ref={sentinelRef} className="text-center py-4">
          <button className="shelf-primary px-6" type="button"
            onClick={() => setVisibleCount((current) => current + PAGE_SIZE)}>회차 더 보기</button>
        </div>
      )}

      <footer className="archive-footer">
        <p>수록 기준 <time>{formatISODate(dataMeta.updatedAt)}</time></p>
        <a href="https://tr.game.onstove.com/archive/trstory" target="_blank" rel="noreferrer">공식 라이브러리에서 최신 회차 확인</a>
        <Link href="/privacy">개인정보 처리 안내</Link>
        <p className="archive-credit">비공식 아카이브. 작품의 저작권은 RHAON Entertainment와 Blomics에 있습니다.</p>
      </footer>
    </main>
  </div>;
}
