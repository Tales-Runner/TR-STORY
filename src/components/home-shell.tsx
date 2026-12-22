"use client";

import { useReadingEntry } from "@/lib/use-reading-entry";

import { useMemo, useState, useEffect, useRef } from "react";
import Link from "next/link";
import { dataMeta } from "@/lib/api";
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
import { Discovery } from "./discovery";
import { CharacterIntro, CharacterShelf } from "./character-shelf";
import { getCharacters, matchingWork } from "@/lib/discovery";
import { seriesPath } from "@/lib/series-pages";
import { LibraryNav, useSelectionLine } from "./library-nav";
import { useHomeFilters } from "@/lib/use-home-filters";
import { homeQuery, parseHomeFilters, readListReturn, rememberList } from "@/lib/list-navigation";
import {
  FilterSelect,
  SeriesCard,
  StoryRow,
} from "./home-shell-parts";

/** 무한 스크롤 페이지 크기 — 모바일 첫 화면에 ~2~3 줄이 보이도록. */
const PAGE_SIZE = 12;
const STATUS_LABELS = { all: "", continue: "이어 읽기", unread: "안 읽음", bookmark: "책갈피" } as const;

export function HomeShell({ stories }: { stories: StoryListItem[] }) {
  const { filters, update, loaded: filtersLoaded } = useHomeFilters();
  const { q, year: yearFilter, series: seriesFilter, sort, view } = filters;
  const current = filters.page ?? (!filters.shelf && homeQuery(filters) ? "stories" : "home");
  const cardOrder = current === "home" && filters.shelf !== "recent" ? "asc" : sort;
  const viewRef = useSelectionLine<HTMLDivElement>(current + view);
  const [showFilters, setShowFilters] = useState(false);
  const { readIds, bookmarkIds, progress, lastReadAt, ready, storageError, toggleBookmark } = useReadStatus();
  const position = current === "home" ? 0 : current === "characters" ? 3 : view === "series" ? 1 : 2;
  const entryRef = useReadingEntry<HTMLElement>("library", filtersLoaded ? current + view : null, position);
  const series = useMemo(() => getStorySeries(stories), [stories]);
  const queue = useMemo(() => getReadingQueue(series, readIds, progress, lastReadAt),
    [series, readIds, progress, lastReadAt]);
  const choices = useMemo(() => getCharacters(stories), [stories]);
  const character = choices.find(({ name }) => name === filters.character) ?? choices[0];
  const seriesCounts = useMemo(() => getSeriesCounts(stories), [stories]);
  const seriesReadCounts = useMemo(() => getSeriesReadCounts(stories, readIds), [stories, readIds]);
  const seriesChoices = useMemo(() => getSeriesChoices(stories), [stories]);
  const yearChoices = useMemo(() => groupByYear(stories).map((group) => group.label)
    .filter((label) => /^\d{4}/.test(label)), [stories]);

  const filtered = useMemo(() => filterStories({
    stories: filters.status === "continue" ? queue.map((item) => item.story) : stories,
    yearFilter, seriesFilter, query: q, unreadOnly: filters.status === "unread", continueOnly: false,
    bookmarkOnly: filters.status === "bookmark", ready, readIds, bookmarkIds, progress,
  }), [stories, filters.status, queue, yearFilter, seriesFilter, q, ready, readIds, bookmarkIds, progress]);
  const seriesCards = useMemo<SeriesCardData[]>(
    () => getSeriesCards({ series, filtered, readIds, sort: cardOrder }), [series, filtered, readIds, cardOrder]);
  const requested = splitEpisodeQuery(q);
  const activeConditions = [yearFilter !== "all" && yearFilter, seriesFilter !== "all" && seriesFilter,
    STATUS_LABELS[filters.status]].filter(Boolean);
  const alternative = requested && !filtered.length && !activeConditions.length && matchingWork(series, requested.title);

  function go(href: string) {
    const next = parseHomeFilters(href.slice(1));
    update({ page: undefined, character: undefined, shelf: undefined, ...next }, true);
    setShowFilters(false);
    window.scrollTo(0, 0);
  }
  function search(value: string) {
    if (current === "stories") update({ q: value, page: "stories" });
    else update({ ...parseHomeFilters(""), page: "stories", character: undefined, shelf: undefined, q: value }, true);
    window.scrollTo(0, 0);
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
      restoredList.current = true;
      return;
    }
    if (view === "episode" && visibleCount < Math.min(filtered.length, saved.visibleCount)) return;
    const frame = requestAnimationFrame(() => {
      window.scrollTo(0, saved.scrollY);
      restoredList.current = true;
    });
    return () => cancelAnimationFrame(frame);
  }, [filtersLoaded, ready, visibleCount, filtered.length, view]);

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
    <LibraryNav current={current} onSelect={go} query={q} onSearch={search} />
    <main ref={entryRef} className="shelf-main">
      {storageError && <p role="alert" className="my-3 text-sm">{storageError}</p>}
      {current === "home" ? <Discovery series={series} cards={seriesCards} queue={queue} go={go}
          choices={choices} shelf={filters.shelf} onShelf={(shelf) => update({ shelf })} />
        : current === "characters" && character ? <>
          <CharacterShelf choices={choices} selected={character.name} go={go} />
          <section key={character.name} className="character-results">
            <CharacterIntro character={character} />
            <div className="character-stories">
              <div className="related-heading">
                <h2>관련 회차 {character.episodes.length}편</h2>
                <span>제목과 태그 기준</span>
              </div>
              <ol>{character.episodes.map(row)}</ol>
            </div>
          </section>
        </> : <>
          <div className="catalog-heading">
            <h1 className="section-title">{q ? "검색 결과" : "전체 스토리"}</h1>
            <span role="status">{seriesCards.length}작품 {filtered.length}편</span>
          </div>
          <div className="catalog-tools">
            <div ref={viewRef} className="view-switch selection-line" role="group" aria-label="목록 보기">
              <button type="button" aria-pressed={view === "series"} onClick={() => update({ page: "stories", view: "series" }, true)}>작품별</button>
              <button type="button" aria-pressed={view === "episode"} onClick={() => update({ page: "stories", view: "episode" }, true)}>회차별</button>
            </div>
            <div className="shelf-gallery-tools">
              <div className="series-sort" role="group" aria-label="정렬">
                <button type="button" aria-pressed={sort === "asc"} onClick={() => update({ page: "stories", sort: "asc" })}>
                  {view === "series" ? "첫 공개순" : "첫 회부터"}
                </button>
                <button type="button" aria-pressed={sort === "desc"} onClick={() => update({ page: "stories", sort: "desc" })}>최신순</button>
              </div>
              <button type="button" className="shelf-filter" aria-expanded={showFilters} aria-controls="home-filters"
                onClick={() => setShowFilters(!showFilters)}>
                <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.5" fill="none" aria-hidden="true">
                  <path d="M1 5h3m4 0h7M1 11h7m4 0h3"/><circle cx="6" cy="5" r="2"/><circle cx="10" cy="11" r="2"/>
                </svg>필터
              </button>
            </div>
          </div>
          <div id="home-filters" hidden={!showFilters}>
            <div className="shelf-filter-fields">
              <FilterSelect
                value={yearFilter}
                onChange={(year) => update({ page: "stories", year })}
                ariaLabel="연도"
                options={[
                  { value: "all", label: "전체 연도" },
                  ...yearChoices.map((y) => ({ value: y, label: y })),
                ]}
              />
              <FilterSelect
                value={seriesFilter}
                onChange={(series) => update({ page: "stories", series })}
                ariaLabel="시리즈"
                options={[
                  { value: "all", label: "전체 시리즈" },
                  ...seriesChoices.map((s) => ({ value: s, label: s })),
                ]}
              />
              <div className="shelf-status">
                {(["continue", "unread", "bookmark"] as const).map((value) => (
                  <button type="button" key={value} aria-pressed={filters.status === value}
                    onClick={() => update({ page: "stories", status: filters.status === value ? "all" : value })}>
                    {STATUS_LABELS[value]}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {activeConditions.length > 0 && <div className="shelf-result">
            <p>{activeConditions.join(", ")}</p>
            <button type="button" onClick={() => update({ page: "stories", year: "all", series: "all", status: "all" })}>필터 초기화</button>
          </div>}
          {!filtered.length ? <section className="library-empty">
            {alternative ? <>
              <h2>{alternative.label} {requested?.number}화를 찾지 못했어요</h2>
              <p>수록된 {alternative.episodes.length}편에서 회차를 직접 골라보세요.</p>
              <Link href={seriesPath(alternative.id)} prefetch={false}>{alternative.label} 회차 보기</Link>
            </> : <>
              <h2>{q ? "검색 결과가 없어요" : "조건에 맞는 회차가 없어요"}</h2>
              <p>{activeConditions.length ? "필터를 풀고 다시 찾아보세요." : "작품 이름이나 캐릭터 이름으로 검색해 보세요."}</p>
              <button type="button" className="read-button" onClick={() => go("/?page=stories")}>전체 스토리 보기</button>
            </>}
          </section> : view === "series" ? (
            <ul key={sort} className="shelf-grid sorted-list">{seriesCards.map((data, index) => <li key={data.id}>
              <SeriesCard data={data} priority={index < 4} showYear reading={queue.find((item) => item.work.id === data.id)}
                direct={!!requested} showMatches={!!requested || data.count < data.totalCount} />
            </li>)}</ul>
          ) : <div key={sort} className="episode-groups sorted-list">{groups.map((group) => (
            <section key={group.label}>
              <h2>{group.label}</h2>
              <ol>{group.items.map(row)}</ol>
            </section>
          ))}</div>}
        </>}

        {hasMore && (
          <div ref={sentinelRef} className="text-center py-4">
            <button className="shelf-primary px-6" type="button"
              onClick={() => setVisibleCount((current) => current + PAGE_SIZE)}>회차 더 보기</button>
          </div>
        )}

        <footer className="archive-footer">
          <p>수록 기준 <time>{formatISODate(dataMeta.updatedAt)}</time></p>
          <a href="https://tr.game.onstove.com/archive/trstory" target="_blank" rel="noreferrer">공식 라이브러리에서 최신 회차 확인 ↗</a>
          <Link href="/privacy">개인정보 처리 안내</Link>
          <p className="archive-credit">비공식 아카이브. 작품의 저작권은 RHAON Entertainment와 Blomics에 있습니다.</p>
        </footer>
      </main>

    </div>;
}
