"use client";

import { useReadingEntry } from "@/lib/use-reading-entry";

import { useMemo, useState, useCallback, useEffect, useRef } from "react";
import Link from "next/link";
import { dataMeta } from "@/lib/api";
import {
  formatISODate,
} from "@/lib/format";
import type { StoryListItem } from "@/lib/types";
import { useReadStatus } from "@/lib/use-read-status";
import { episodeTitleInSeries, getStorySeries, seriesLabel } from "@/lib/series";
import {
  filterStories,
  getContinueReading,
  getSeriesCards,
  getSeriesChoices,
  getSeriesCounts,
  getSeriesReadCounts,
  groupByYear,
  groupVisibleStories,
  type SeriesCardData,
} from "@/lib/story-selectors";
import { LibraryNav } from "./library-nav";
import { useHomeFilters } from "@/lib/use-home-filters";
import { readListReturn, rememberList } from "@/lib/list-navigation";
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
  const unreadOnly = filters.status === "unread";
  const continueOnly = filters.status === "continue";
  const bookmarkOnly = filters.status === "bookmark";
  const [showFilters, setShowFilters] = useState(false);


  const {
    readIds,
    favoriteIds,
    bookmarkIds,
    progress,
    lastReadAt,
    ready,
    storageError,
    toggleFavorite,
    toggleBookmark,
  } = useReadStatus();

  const entryRef = useReadingEntry<HTMLElement>("library", filtersLoaded ? view : null);

  const allGroups = useMemo(() => groupByYear(stories), [stories]);

  // 시리즈별 총편수 / 읽은 편수 — 모든 스토리 기준 (필터와 무관).
  const seriesCounts = useMemo(() => getSeriesCounts(stories), [stories]);
  const seriesReadCounts = useMemo(
    () => getSeriesReadCounts(stories, readIds),
    [stories, readIds]
  );

  // URL에서 읽은 검색어와 목록 복원이 같은 렌더에 적용돼야 한다.
  const filtered = useMemo(
    () =>
      filterStories({
        stories,
        yearFilter,
        seriesFilter,
        query: q,
        unreadOnly,
        continueOnly,
        bookmarkOnly,
        ready,
        readIds,
        bookmarkIds,
        progress,
      }),
    [
      stories,
      yearFilter,
      seriesFilter,
      q,
      unreadOnly,
      continueOnly,
      bookmarkOnly,
      ready,
      readIds,
      bookmarkIds,
      progress,
    ]
  );

  const series = useMemo(() => getStorySeries(stories), [stories]);
  const seriesCards = useMemo<SeriesCardData[]>(
    () => getSeriesCards({ series, filtered, readIds, sort }),
    [series, filtered, readIds, sort]
  );

  // ── Infinite scroll (회차 뷰 전용) ──────────────────────────────────
  // 필터 결과 중 PAGE_SIZE 씩 증가시키며 노출. 필터/검색이 바뀌면 visibleCount 를
  // 다시 PAGE_SIZE 로 리셋한다 (다른 필터 결과를 끝까지 펼친 상태에서 위에 머무
  // 르면 어색하므로). render-phase setState 로 동기화 (effect 한 프레임 늦으면
  // 이전 필터 카드들이 잠깐 깜빡임).
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [prevFilterKey, setPrevFilterKey] = useState("");
  const filterKey = `${view}|${yearFilter}|${seriesFilter}|${q}|${unreadOnly}|${continueOnly}|${bookmarkOnly}|${sort}`;
  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey);
    setVisibleCount(PAGE_SIZE);
  }

  // 시리즈 뷰에서는 28개 안팎이라 페이징이 의미 없음 — 회차 뷰일 때만 hasMore.
  const hasMore = view === "episode" && visibleCount < filtered.length;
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

  const unfinished = useMemo(
    () => getContinueReading(stories, progress, lastReadAt, stories.length, readIds),
    [stories, readIds, progress, lastReadAt]
  );
  const continueReading = unfinished.slice(0, 3);
  const readingSeries = useMemo(() => {
    const latest = new Map<string, StoryListItem>();
    for (const story of unfinished) {
      const key = seriesLabel(story) ?? "기타";
      if (!latest.has(key)) latest.set(key, story);
    }
    return latest;
  }, [unfinished]);

  // 어떤 필터/검색도 적용 안 됐을 때만 "이어 읽기" 보여줌.
  const isFreshList =
    !q.trim() &&
    yearFilter === "all" &&
    seriesFilter === "all" &&
    !unreadOnly &&
    !continueOnly &&
    !bookmarkOnly;


  const resetFilters = () => update({ q: "", year: "all", series: "all", status: "all" }, true);

  // 시리즈 옵션: 데이터에서 자동 추출 + 가장 최근 회차 기준 내림차순.
  // "캐릭터 스토리" 는 단편 모음(서로 다른 캐릭터별 1~3편) 이라 다른 시리즈와
  // 같은 축으로 정렬하면 어색하다 — 항상 맨 뒤 sentinel 로 강제.
  const seriesChoices = useMemo(() => getSeriesChoices(stories), [stories]);

  const groups = useMemo(() => {
    return groupVisibleStories(filtered, sort, visibleCount);
  }, [filtered, sort, visibleCount]);

  const handleToggleBookmark = useCallback(
    (e: React.MouseEvent, id: number) => {
      e.preventDefault();
      e.stopPropagation();
      toggleBookmark(id);
    },
    [toggleBookmark]
  );

  const handleToggleFavorite = useCallback(
    (e: React.MouseEvent, id: number) => {
      e.preventDefault();
      e.stopPropagation();
      toggleFavorite(id);
    },
    [toggleFavorite]
  );

  const yearChoices = allGroups.map((g) => g.label);

  useEffect(() => {
    if (!filtersLoaded) return;
    const saved = readListReturn();
    if (saved?.href === window.location.pathname + window.location.search) {
      // Restore the expanded episode list before its scroll offset.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setVisibleCount(Math.max(PAGE_SIZE, Math.min(stories.length, saved.visibleCount)));
    }
  }, [filtersLoaded, stories.length]);

  const restoredList = useRef(false);
  useEffect(() => {
    if (!filtersLoaded || !ready || restoredList.current) return;
    const saved = readListReturn();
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

  const activeConditions = [
    yearFilter !== "all" && yearFilter,
    seriesFilter !== "all" && seriesFilter,
    STATUS_LABELS[filters.status],
  ].filter(Boolean);
  const count = view === "series" ? seriesCards.length + "작품" : filtered.length + "편";
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

  return (
    <div className="story-home pb-12"
      onClickCapture={(event) => {
        const link = (event.target as Element).closest("a");
        if (link?.getAttribute("href")?.startsWith(basePath + "/stories/")) rememberList(visibleCount);
      }}>
      {/* Search and view switch stay visible; secondary filters expand on demand. */}
      <header className="shelf-header">
        <div className="shelf-bar">
          <a
            href={(process.env.NEXT_PUBLIC_BASE_PATH ?? "") + "/"}
            className="shelf-brand"
          >
            테런 스토리
          </a>

          {/* Search input — borderless, surface-tinted background */}
          <div className="shelf-search relative flex-1 min-w-0">
            <input
              type="search"
              value={q}
              onChange={(e) => update({ q: e.target.value })}
              placeholder="제목이나 태그로 검색"
              aria-label="제목이나 태그로 검색"
              className="w-full bg-[var(--color-surface-alt)] pl-9 pr-7 py-2 text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-muted)]"
            />
            <svg
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)]"
              width="14"
              height="14"
              viewBox="0 0 20 20"
              fill="none"
            >
              <circle cx="9" cy="9" r="6" stroke="currentColor" strokeWidth="2" />
              <path
                d="M14 14L17 17"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
            {q && (
              <button
                onClick={() => update({ q: "" })}
                aria-label="검색어 지우기"
                className="absolute right-0 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center text-[var(--color-text-soft)] hover:text-[var(--color-text)]"
              >
                <svg width="12" height="12" viewBox="0 0 16 16" fill="none">
                  <path
                    d="M3 3l10 10M13 3L3 13"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            )}
          </div>

        </div>

        <LibraryNav current={view} onSelect={(next) => update({ view: next }, true)}>
          <div className="shelf-gallery-tools">
            <div className="shelf-gallery-sort">
              <select aria-label={view === "series" ? "시리즈 정렬" : "회차 정렬"} value={sort} disabled={!filtersLoaded}
                onChange={(event) => update({ sort: event.target.value === "asc" ? "asc" : "desc" })}>
                <option value="desc">최신순</option>
                <option value="asc">과거순</option>
              </select>
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path d="m4 6 4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
            <button type="button" aria-expanded={showFilters} aria-controls="home-filters"
              onClick={() => setShowFilters((shown) => !shown)}
              className="shelf-filter">
              <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.5" fill="none" aria-hidden="true">
                <path d="M1 5h3m4 0h7M1 11h7m4 0h3"/><circle cx="6" cy="5" r="2"/><circle cx="10" cy="11" r="2"/>
              </svg>
              필터
            </button>
          </div>
        </LibraryNav>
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
      </header>

      {/* Body */}
      <main ref={entryRef} className="shelf-main">
        <h1 className="sr-only">테일즈런너 웹툰과 영상</h1>
        {storageError && <p role="alert" className="py-2 text-sm">{storageError}</p>}
        <div className={isFreshList ? "sr-only" : "shelf-result"}>
          <p role="status">
            {q.trim() && <span>‘{q.trim()}’ 검색 결과</span>}
            {activeConditions.map((condition, index) => <span key={index}>{condition}</span>)}
            <strong>{count}</strong>
          </p>
          {!isFreshList && <button type="button" onClick={resetFilters}>전체 보기</button>}
        </div>
        {isFreshList && continueReading.length > 0 && (
          <section className="shelf-resume" aria-labelledby="shelf-resume-heading">
            <h2 id="shelf-resume-heading">이어 읽기</h2>
            <ul>
              {continueReading.map((story) => {
                const label = seriesLabel(story);
                const episode = label ? episodeTitleInSeries(story.subject, label) : story.subject;
                const percent = Math.round((progress.get(story.id) ?? 0) * 100);
                return (
                  <li key={story.id}>
                    <Link href={`/stories/${story.id}/`} prefetch={false} className="shelf-resume-link">
                      {story.thumbnail && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img src={story.thumbnail} width={88} height={50} alt="" referrerPolicy="no-referrer" />
                      )}
                      <span className="shelf-resume-detail">
                        <strong>{label ?? episode}</strong>
                        <span className="shelf-resume-caption">
                          {label && episode !== label && <span>{episode}</span>}
                          <span>{percent}%</span>
                        </span>
                        <span className="shelf-resume-track" aria-hidden="true"><span style={{ width: `${percent}%` }} /></span>
                      </span>
                      <span className="shelf-resume-arrow" aria-hidden="true">→</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {view === "series" ? (
          <section aria-label="시리즈">
            {seriesCards.length === 0 ? (
              <p className="py-16 text-center text-sm text-[var(--color-text-muted)]">조건에 맞는 시리즈가 없습니다.</p>
            ) : (
              <ul className="shelf-grid" data-recent={isFreshList && sort === "desc" ? "true" : undefined}>
                {seriesCards.map((sc, index) => (
                  <li key={sc.id}>
                    <SeriesCard data={sc} reading={readingSeries.get(sc.label)}
                      priority={index === 0} showMatches={!isFreshList && (sc.count < sc.totalCount || sc.count === 1)} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        ) : groups.length === 0 ? (
          <div className="py-16 text-center text-sm text-[var(--color-text-muted)]">
            조건에 맞는 결과가 없습니다.
          </div>
        ) : (
          groups.map((g) => (
            <section key={g.label} className="mb-6">
              <h2 className="mb-1 flex items-baseline gap-2 text-[15px] font-bold text-[var(--color-text-soft)]">
                {g.label}
                <span className="text-[11px] font-medium text-[var(--color-text-muted)]">
                  {g.items.length}
                </span>
              </h2>
              <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 sm:gap-x-4 gap-y-1">
                {g.items.map((s) => {
                  const read = readIds.has(s.id);
                  const prog = progress.get(s.id) ?? 0;
                  const sk = seriesLabel(s);
                  const seriesTotal = sk ? seriesCounts.get(sk) ?? 0 : 0;
                  const seriesRead = sk ? seriesReadCounts.get(sk) ?? 0 : 0;
                  return (
                    <li key={s.id}>
                      <StoryRow
                        story={s}
                        read={read}
                        bookmark={bookmarkIds.has(s.id)}
                        favorite={favoriteIds.has(s.id)}
                        progress={prog}
                        seriesLabel={sk}
                        seriesRead={seriesRead}
                        seriesTotal={seriesTotal}
                        inSeries={seriesFilter !== "all"}
                        onToggleBookmark={(e) =>
                          handleToggleBookmark(e, s.id)
                        }
                        onToggleFavorite={(e) =>
                          handleToggleFavorite(e, s.id)
                        }
                      />
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}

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

    </div>
  );
}
