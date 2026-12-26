"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { db } from "@/lib/db";
import { getStorySeries, seriesForStory, seriesLabel } from "@/lib/series";
import { seriesPath } from "@/lib/series-pages";
import { getReadingQueue, getReadTimeline, getSeasonReading, getTimedStories, mapStoriesById } from "@/lib/story-selectors";
import { readListReturn, readingPath, rememberList } from "@/lib/list-navigation";
import { isChaosRoute, useReadingRoute } from "@/lib/use-chaos-route";
import type { StoryListItem } from "@/lib/types";
import { useReadStatus } from "@/lib/use-read-status";
import { useReadingEntry } from "@/lib/use-reading-entry";
import { LibraryNav, useSelectionLine } from "./library-nav";
import { ReadingLink } from "./reading-link";
import { StoryRow } from "./home-shell-parts";
import { ReadingBackup } from "./reading-backup";

const tabs = [
  ["continue", "이어 읽기", "읽던 작품이 없어요", "읽다가 멈춘 곳이나 다 읽은 회차의 다음 편이 여기에 표시돼요."],
  ["likes", "찜한 작품", "아직 찜한 작품이 없어요", "작품 화면에서 별을 누르면 시리즈 전체가 저장돼요."],
  ["marks", "책갈피", "저장한 회차가 없어요", "회차 옆 책갈피를 눌러 다시 볼 장면을 모아 보세요."],
  ["history", "읽은 기록", "끝까지 읽은 회차가 없어요", "다 읽은 회차는 날짜별로 모아 볼 수 있어요."],
] as const;
type Tab = typeof tabs[number][0];

export function MyPageShell({ stories }: { stories: StoryListItem[] }) {
  const route = useReadingRoute();
  const [tab, setTab] = useState<Tab>("continue");
  const [legacyError, setLegacyError] = useState(false);
  const { readIds, bookmarkIds, progress, lastReadAt, entries, ready, storageError, refresh, toggleBookmark, toggleFavorite } = useReadStatus();
  const tabsRef = useSelectionLine<HTMLDivElement>(tab);
  const entryRef = useReadingEntry<HTMLDivElement>("library", "records-" + tab, 3 + tabs.findIndex(([id]) => id === tab));

  useEffect(() => {
    function readTab() {
      const selected = new URLSearchParams(window.location.search).get("tab");
      setTab(tabs.find(([id]) => id === selected)?.[0] ?? "continue");
    }
    readTab();
    window.addEventListener("popstate", readTab);
    return () => window.removeEventListener("popstate", readTab);
  }, []);
  useEffect(() => {
    if (!ready) return;
    const saved = readListReturn(true);
    if (!saved || saved.href !== window.location.pathname + window.location.search) return;
    const frame = requestAnimationFrame(() => window.scrollTo(0, saved.scrollY));
    return () => cancelAnimationFrame(frame);
  }, [ready]);

  const byId = useMemo(() => mapStoriesById(stories), [stories]);
  const series = useMemo(() => getStorySeries(stories), [stories]);
  const queue = useMemo(() => getReadingQueue(series, readIds, progress, lastReadAt, route), [series, readIds, progress, lastReadAt, route]);
  const completed = tab === "continue" && !queue.length && readIds.size > 0 &&
    getSeasonReading(series, readIds, progress, lastReadAt, route).completed;
  const bookmarks = getTimedStories(entries, byId, "bookmarkedAt");
  const legacy = getTimedStories(entries, byId, "favoritedAt");
  const likes = getTimedStories(entries, byId, "seriesFavoritedAt").flatMap(({ story }) =>
    series.filter((work) => work.representative.id === story.id));
  const history = getReadTimeline(entries, byId);
  const counts = { continue: queue.length, likes: likes.length, marks: bookmarks.length, history: history.length };
  const progressRows = series.flatMap((work) => {
    const count = work.episodes.filter(({ id }) => readIds.has(id)).length;
    return count > 0 ? [{ work, count }] : [];
  });
  const active = tabs.find(([id]) => id === tab) ?? tabs[0];

  function workPath(id: string) {
    return readingPath(seriesPath(id), isChaosRoute(route, id));
  }

  function row(story: StoryListItem) {
    return <StoryRow story={story} read={readIds.has(story.id)} bookmark={bookmarkIds.has(story.id)}
      chaos={isChaosRoute(route, seriesForStory(story).id)}
      progress={progress.get(story.id) ?? 0} seriesLabel={seriesLabel(story)} seriesRead={0} seriesTotal={0}
      onToggleBookmark={() => void toggleBookmark(story.id)} />;
  }
  async function removeLegacy(id: number) {
    const saved = await db.stories.toggleFavoriteAtomic(id);
    setLegacyError(saved === null);
    await refresh();
  }

  return <div className="story-home">
    <LibraryNav current="records"/>
    <main className="reading-library" onClickCapture={(event) => {
      const href = (event.target as Element).closest("a")?.getAttribute("href");
      if (href?.includes("/stories/") || href?.includes("/series/")) rememberList();
    }}>
      <h1 className="section-title">내 서재</h1>
      <div ref={tabsRef} role="group" aria-label="서재 목록" className="view-switch library-switch selection-line">
        {tabs.map(([id, title]) => <button type="button" key={id} aria-pressed={id === tab} onClick={() => {
          if (tab === id) return;
          const url = new URL(window.location.href);
          if (id === "continue") url.searchParams.delete("tab");
          else url.searchParams.set("tab", id);
          window.history.pushState(null, "", url);
          setTab(id);
        }}>{title}</button>)}
      </div>
      {storageError && <p role="alert">{storageError}</p>}
      <div ref={entryRef}>
        {!ready ? <p role="status" className="py-10">읽기 기록을 불러오는 중…</p> : <>
          {!counts[tab] && <section className="library-empty">
            {completed ? <>
              <h2>{route === "chaos" ? "카오스 정주행을 마쳤어요" : "모든 작품을 다 읽었어요"}</h2>
              <p>읽은 기록에서 다시 보고 싶은 회차를 찾아보세요.</p>
            </> : <><h2>{active[2]}</h2><p>{active[3]}</p></>}
            <Link href={readingPath("/", route === "chaos")}>작품 둘러보기</Link>
          </section>}
          {tab === "continue" && <ul className="library-queue">
            {queue.map((item) => <li key={item.work.id}>
              <ReadingLink item={item} chaos={isChaosRoute(route, item.work.id)}/>
              <Link href={workPath(item.work.id)} prefetch={false} className="library-link"
                aria-label={item.work.label + " 회차 목록"}>회차 목록</Link>
            </li>)}
          </ul>}
          {tab === "likes" && <ul>
            {likes.map((work) => <li key={work.id} className="liked-work">
              <Link href={workPath(work.id)} prefetch={false}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={work.representative.thumbnail} alt="" width={126} height={71} referrerPolicy="no-referrer" />
                <div><strong>{work.label}</strong><small>전체 {work.episodes.length}편</small></div>
              </Link>
              <button type="button" aria-label={work.label + " 찜 해제"} onClick={() => void toggleFavorite(work.representative.id)}>찜 해제</button>
            </li>)}
          </ul>}
          {tab === "marks" && <ul>{bookmarks.map(({ story }) => <li key={story.id}>{row(story)}</li>)}</ul>}
          {tab === "history" && <>
            {progressRows.length > 0 && <details className="progress-list">
              <summary>작품별 읽은 편수</summary>
              {progressRows.map(({ work, count }) =>
                <Link key={work.id} prefetch={false} href={workPath(work.id)}>
                  <strong>{work.label}</strong><span>{count}/{work.episodes.length}편 보기</span>
                </Link>)}
            </details>}
            {history.map(({ date, items }) => <section className="history-day" key={date}>
              <h2>{date}</h2>
              <ul>{items.map(({ story, at }) => <li key={story.id}>
                <time dateTime={new Date(at).toISOString()}>{new Date(at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}</time>
                {row(story)}
              </li>)}</ul>
            </section>)}
          </>}
        </>}
      </div>
      {legacy.length > 0 && <details className="progress-list">
        <summary>이전에 즐겨찾은 회차 {legacy.length}편</summary>
        {legacyError && <p role="alert">즐겨찾기를 해제하지 못했어요.</p>}
        {legacy.map(({ story }) => <div className="legacy-entry" key={story.id}>
          <Link href={readingPath(`/stories/${story.id}/`, isChaosRoute(route, seriesForStory(story).id))} prefetch={false}>{story.subject}</Link>
          <button type="button" onClick={() => void removeLegacy(story.id)} aria-label={story.subject + " 즐겨찾기 해제"}>해제</button>
        </div>)}
      </details>}
      <ReadingBackup onImported={refresh} />
      <p className="text-xs leading-relaxed text-[var(--color-text-soft)]">
        기록은 이 브라우저에만 저장됩니다. <Link className="underline" href="/privacy/">개인정보 처리 안내</Link>
      </p>
    </main>
  </div>;
}
