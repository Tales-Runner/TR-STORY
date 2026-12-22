"use client";

import { rememberReadingCover, useReadingEntry } from "@/lib/use-reading-entry";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { StoryListItem } from "@/lib/types";
import { useReadStatus } from "@/lib/use-read-status";
import { episodeTitleInSeries } from "@/lib/series";
import { getSeriesReadingAction, type SortOrder } from "@/lib/story-selectors";
import { seriesPath } from "@/lib/series-pages";
import type { getRelatedWorks, seriesInfo } from "@/lib/discovery";
import { localListPath, parseHomeFilters, readListReturn, rememberList } from "@/lib/list-navigation";
import { StoryRow } from "./home-shell-parts";
import { LibraryNav } from "./library-nav";

type HistoryNavigationEvent = Event & { navigationType: string; destination: { url: string } };

function browseSource() {
  const saved = readListReturn(true);
  const path = saved && localListPath(saved.href, process.env.NEXT_PUBLIC_BASE_PATH ?? "");
  if (!path) return { path: "/?page=stories", title: "전체 스토리" };
  const filters = parseHomeFilters(path.slice(path.indexOf("?")));
  const title = path.startsWith("/me/") ? "내 서재" : filters.q ? `‘${filters.q}’ 검색 결과`
    : filters.page === "characters" ? filters.character + " 이야기" : path === "/" || filters.shelf ? "홈" : "스토리 목록";
  return { path, title };
}

export function SeriesShell({ label, cover, stories, favoriteId, info, related }: {
  label: string; cover: string; stories: StoryListItem[]; favoriteId: number;
  info: ReturnType<typeof seriesInfo>; related: ReturnType<typeof getRelatedWorks>;
}) {
  const { readIds, bookmarkIds, favoriteIds, progress, lastReadAt, ready, storageError, toggleBookmark, toggleFavorite } = useReadStatus();
  const source = ready ? browseSource() : null;
  const favorite = favoriteIds.has(favoriteId);
  const coverRef = useRef<HTMLImageElement>(null);
  const entryRef = useReadingEntry<HTMLDivElement>("series", label);
  const [sort, setSort] = useState<SortOrder>("asc");
  const displayed = sort === "asc" ? stories : [...stories].reverse();
  const first = stories.find((story) => story.hasImages);
  const action = getSeriesReadingAction(stories, readIds, progress, lastReadAt);
  const readingTarget = action && action.kind !== "first" ? action.story.id : undefined;
  const readCount = stories.filter((story) => readIds.has(story.id)).length;

  useEffect(() => {
    const readSort = () => setSort(new URLSearchParams(window.location.search).get("sort") === "desc" ? "desc" : "asc");
    readSort();
    window.addEventListener("popstate", readSort);
    return () => window.removeEventListener("popstate", readSort);
  }, []);

  function changeSort(order: SortOrder) {
    setSort(order);
    const url = new URL(window.location.href);
    if (order === "desc") url.searchParams.set("sort", order);
    else url.searchParams.delete("sort");
    window.history.replaceState(null, "", url);
  }

  useEffect(() => {
    const home = (process.env.NEXT_PUBLIC_BASE_PATH ?? "") + "/";
    const navigation = (window as Window & { navigation?: EventTarget }).navigation;
    const rememberOnBack = (event: Event) => {
      const { navigationType, destination } = event as HistoryNavigationEvent;
      if (navigationType === "traverse" && new URL(destination.url).pathname === home) {
        rememberReadingCover(coverRef.current, "/");
      }
    };
    navigation?.addEventListener("navigate", rememberOnBack);
    return () => navigation?.removeEventListener("navigate", rememberOnBack);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const saved = readListReturn();
    if (!saved || saved.href !== window.location.pathname + window.location.search) return;
    const frame = requestAnimationFrame(() => window.scrollTo(0, saved.scrollY));
    return () => cancelAnimationFrame(frame);
  }, [ready]);

  return <div className="story-home">
    <LibraryNav current="stories" />
    <main className="series-page" onClickCapture={(event) => {
    if ((event.target as Element).closest("a")?.getAttribute("href")?.includes("/stories/")) rememberList(stories.length);
  }}>
    <Link className="browse-back" href={source?.path ?? "/?page=stories"} prefetch={false}
      onNavigate={() => rememberReadingCover(coverRef.current, "/")}>
      <span aria-hidden="true">←</span> <span>{source?.title ?? "전체 스토리"}</span>
    </Link>
    <div ref={entryRef}>
      <header className="series-heading">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={coverRef} className="series-art" src={cover} alt="" width={560} height={316} referrerPolicy="no-referrer" />
        <div className="series-info">
          <p className="work-info"><span>{info.years}</span><span>{info.format}</span></p>
          <div className="work-title">
            <h1>{label}</h1>
            <button type="button" className="favorite-button" disabled={!ready} aria-pressed={favorite}
              aria-label={favorite ? "작품 찜 해제" : "작품 찜"} onClick={() => void toggleFavorite(favoriteId)}>
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill={favorite ? "currentColor" : "none"}>
                <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"
                  stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/>
              </svg>
              {favorite ? "찜함" : "찜"}
            </button>
          </div>
          {label.includes("카오스") && <Link className="saga-link" href="/?q=카오스&sort=asc" prefetch={false}>
            카오스 공개 순서 보기 <span aria-hidden="true">→</span>
          </Link>}
          {readCount > 0 && <p className="series-read-count">{stories.length}편 중 {readCount}편 읽음</p>}
          {storageError && <p role="alert" className="py-2 text-sm">{storageError}</p>}
          {!ready && first && <div className="series-actions">
            <button type="button" disabled className="shelf-primary series-read-action">읽기 기록 확인 중…</button>
          </div>}
          {ready && action && (
            <div className="series-actions">
              <Link href={`/stories/${action.story.id}/${action.kind === "first" && !storageError ? "?start=1" : ""}`} prefetch={false}
                className="shelf-primary series-read-action">
                <span>{action.kind === "first" ? "처음부터 읽기" : action.kind === "resume" ? "이어 읽기" : "다음 회차 읽기"}</span>
                {action.kind !== "first" && (
                  <small>
                    {episodeTitleInSeries(action.story.subject, label)}
                    {action.kind === "resume" && ` (${Math.round((progress.get(action.story.id) ?? 0) * 100)}%)`}
                  </small>
                )}
                <span aria-hidden="true" className="series-read-arrow">→</span>
              </Link>
              {action.kind !== "first" && first && !storageError && <Link href={`/stories/${first.id}/?start=1`} prefetch={false} className="series-restart">
                처음부터
              </Link>}
            </div>
          )}
        </div>
      </header>
      <section aria-labelledby="series-episodes" className="series-list">
        <div className="series-list-header">
          <h2 id="series-episodes">전체 회차 <span>{stories.length}편</span></h2>
          {stories.length > 1 && (
            <div className="series-sort" role="group" aria-label="회차 정렬">
              <button type="button" disabled={!ready} aria-pressed={sort === "asc"} onClick={() => changeSort("asc")}>첫 회부터</button>
              <button type="button" disabled={!ready} aria-pressed={sort === "desc"} onClick={() => changeSort("desc")}>최신순</button>
            </div>
          )}
        </div>
        <ol key={sort} className="series-episodes sorted-list">
          {displayed.map((story) => <li key={story.id} data-reading-target={readingTarget === story.id || undefined}>
            <StoryRow story={story} read={readIds.has(story.id)} bookmark={bookmarkIds.has(story.id)}
              progress={progress.get(story.id) ?? 0}
              seriesLabel={label} seriesRead={readCount} seriesTotal={stories.length} inSeries
              onToggleBookmark={() => { void toggleBookmark(story.id); }} />
          </li>)}
        </ol>
      </section>
      <nav className="related-works" aria-label="공개 순으로 작품 이동">
        {related.map((work) => <Link key={work.id} href={seriesPath(work.id)} prefetch={false}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={work.cover} alt="" width={115} height={65} loading="lazy" referrerPolicy="no-referrer" />
          <div><small>{work.caption} {work.years}</small><strong>{work.label}</strong></div>
        </Link>)}
      </nav>
      <p className="mt-8 text-xs leading-relaxed text-[var(--color-text-soft)]">
        이 비공식 뷰어에 실린 작품의 권리는 RHAON Entertainment와 Blomics에 있습니다.
      </p>
    </div>
    </main>
  </div>;
}
