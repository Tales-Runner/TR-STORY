"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import { formatDate, parseHashTags } from "@/lib/format";
import { STORY_CATEGORY_LABEL } from "@/lib/types";
import type { StoryListItem } from "@/lib/types";
import { useReadStatus } from "@/lib/use-read-status";
import {
  getContinueReading,
  getReadTimeline,
  getSeriesProgress,
  getTimedStories,
  mapStoriesById,
} from "@/lib/story-selectors";
import { BottomNav } from "./bottom-nav";
import { readListReturn, rememberList } from "@/lib/list-navigation";
import { ReadingBackup } from "./reading-backup";

function formatTimestamp(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${y}.${m}.${day} ${hh}:${mm}`;
}

function formatRelative(ms: number): string {
  const diff = Date.now() - ms;
  const min = Math.floor(diff / 60000);
  if (min < 1) return "방금 전";
  if (min < 60) return `${min}분 전`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour}시간 전`;
  const day = Math.floor(hour / 24);
  if (day < 30) return `${day}일 전`;
  const month = Math.floor(day / 30);
  if (month < 12) return `${month}달 전`;
  return `${Math.floor(month / 12)}년 전`;
}

export function MyPageShell({ stories }: { stories: StoryListItem[] }) {
  const { readIds, progress, lastReadAt, entries, ready, refresh } = useReadStatus();
  useEffect(() => {
    if (!ready) return;
    const saved = readListReturn();
    if (!saved || saved.href !== window.location.pathname + window.location.search) return;
    const frame = requestAnimationFrame(() => window.scrollTo(0, saved.scrollY));
    return () => cancelAnimationFrame(frame);
  }, [ready]);

  const storyById = useMemo(() => {
    return mapStoriesById(stories);
  }, [stories]);

  // 책갈피 (bookmarkedAt 내림차순)
  const bookmarks = useMemo(() => {
    return getTimedStories(entries, storyById, "bookmarkedAt");
  }, [entries, storyById]);

  // 즐겨찾기 (favoritedAt 내림차순)
  const favorites = useMemo(() => {
    return getTimedStories(entries, storyById, "favoritedAt");
  }, [entries, storyById]);

  // Unfinished episodes ordered by the last reading time.
  const continueReading = useMemo(() => {
    return getContinueReading(stories, progress, lastReadAt, 8);
  }, [stories, progress, lastReadAt]);

  // 읽음 타임라인 (readAt 내림차순, 날짜별 그룹)
  const readTimeline = useMemo(() => {
    return getReadTimeline(entries, storyById);
  }, [entries, storyById]);

  // 시리즈별 진행률
  const seriesProgress = useMemo(() => {
    return getSeriesProgress(stories, readIds);
  }, [stories, readIds]);

  const totalRead = readTimeline.reduce((sum, group) => sum + group.items.length, 0);
  const sections = [
    { id: "section-bookmark", title: "책갈피", count: bookmarks.length },
    { id: "section-continue", title: "이어 읽기", count: continueReading.length },
    { id: "section-favorite", title: "즐겨찾기", count: favorites.length },
    { id: "section-series", title: "시리즈 진행률", count: seriesProgress.length },
    { id: "section-read", title: "읽음 기록", count: totalRead },
  ].filter(({ count }) => count > 0);

  return (
    <main className="mx-auto w-full max-w-[900px] px-4 pb-28 md:pb-12 pt-6"
      onClickCapture={(event) => {
        if ((event.target as Element).closest("a")?.getAttribute("href")?.includes("/stories/")) rememberList();
      }}>
      <header className="mb-6">
        {/* "← 홈으로" 는 모바일에선 BottomNav 가 대신함. 데스크탑에서만 보임. */}
        <Link
          href="/"
          className="hidden md:inline-flex items-center gap-1 text-xs text-[var(--color-text-soft)] hover:text-[var(--color-brand)]"
        >
          ← 홈으로
        </Link>
        <h1 className="mt-3 text-2xl font-bold text-[var(--color-text)]">
          마이페이지
        </h1>
      </header>

      {!ready ? (
        <p role="status" className="py-12 text-sm text-[var(--color-text-soft)]">기록을 불러오는 중…</p>
      ) : sections.length === 0 ? (
        <section aria-labelledby="empty-library" className="border-t border-[var(--color-border)] py-10 sm:py-14">
          <h2 id="empty-library" className="text-lg font-semibold">아직 읽기 기록이 없어요</h2>
          <p className="mt-2 text-sm text-[var(--color-text-soft)]">읽던 회차와 저장한 작품이 여기에 모여요.</p>
          <Link href="/" className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--color-brand-strong)] px-4 text-sm font-semibold text-white">
            작품 둘러보기 <span aria-hidden="true">→</span>
          </Link>
        </section>
      ) : (
        <>
          {sections.length > 1 && (
            <nav aria-label="내 기록 바로가기" className="mb-5 flex flex-wrap gap-x-5 border-b border-[var(--color-border)]">
              {sections.map(({ id, title }) => (
                <a key={id} href={`#${id}`} className="inline-flex min-h-11 items-center text-sm text-[var(--color-text-soft)] underline-offset-4 hover:underline">
                  {title}
                </a>
              ))}
            </nav>
          )}
          {/* 책갈피 */}
          <Section
            id="section-bookmark"
            title="책갈피"
            count={bookmarks.length}
            icon="bookmark"
          >
            <ul className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-6 divide-y divide-[var(--color-border)] sm:divide-y-0">
              {bookmarks.map(({ story, at }) => (
                <li key={`bm-${story.id}`}>
                  <SmallCard
                    story={story}
                    timestampLabel={formatRelative(at)}
                  />
                </li>
              ))}
            </ul>
          </Section>

          {/* 이어 읽기 */}
          <Section
            id="section-continue"
            title="이어 읽기"
            count={continueReading.length}
            icon="bookopen"
          >
            <ul className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-6 divide-y divide-[var(--color-border)] sm:divide-y-0">
              {continueReading.map((s) => (
                <li key={`con-${s.id}`}>
                  <SmallCard
                    story={s}
                    timestampLabel={`${Math.round((progress.get(s.id) ?? 0) * 100)}% 진행`}
                  />
                </li>
              ))}
            </ul>
          </Section>

          {/* 즐겨찾기 */}
          <Section
            id="section-favorite"
            title="즐겨찾기"
            count={favorites.length}
            icon="star"
          >
            <ul className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-6 divide-y divide-[var(--color-border)] sm:divide-y-0">
              {favorites.map(({ story, at }) => (
                <li key={`fav-${story.id}`}>
                  <SmallCard
                    story={story}
                    timestampLabel={formatRelative(at)}
                  />
                </li>
              ))}
            </ul>
          </Section>

          {/* 시리즈 진행률 */}
          <Section
            id="section-series"
            title="시리즈 진행률"
            count={seriesProgress.length}
            icon="chart"
          >
            <ul className="flex flex-col">
              {seriesProgress.map((s) => (
                <li key={s.label} className="py-2.5">
                  <div className="flex items-baseline justify-between gap-2 mb-1">
                    <span className="text-[13px] font-semibold text-[var(--color-text)] truncate">
                      {s.label}
                    </span>
                    <span className="text-[11px] text-[var(--color-text-muted)] tabular-nums shrink-0">
                      {s.read}/{s.total}
                    </span>
                  </div>
                  <div
                    className="h-[3px] bg-[var(--color-surface-alt)] overflow-hidden"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={s.total}
                    aria-valuenow={s.read}
                  >
                    <div
                      className="h-full bg-[var(--color-brand)]"
                      style={{ width: `${s.percent}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </Section>

          {/* 읽음 타임라인 */}
          <Section
            id="section-read"
            title="읽음 기록"
            count={totalRead}
            icon="clock"
          >
            <ul className="flex flex-col gap-4">
              {(() => {
                const today = (() => {
                  const d = new Date();
                  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
                })();
                return readTimeline.map(({ date, items }) => {
                  const isToday = date === today;
                  return (
                    <li key={date}>
                      <h3
                        className={`mb-2 text-[13px] font-bold ${
                          isToday
                            ? "text-[var(--color-brand-strong)]"
                            : "text-[var(--color-text-soft)]"
                        }`}
                      >
                        {date}
                        {isToday && (
                          <span className="ml-1.5 inline-flex items-center rounded-full bg-[var(--color-brand-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--color-brand-strong)]">
                            오늘
                          </span>
                        )}
                        <span className="ml-1.5 text-[11px] font-normal text-[var(--color-text-muted)]">
                          {items.length}편
                        </span>
                      </h3>
                      <ul className="flex flex-col gap-1.5">
                        {items.map(({ story, at }) => (
                          <li key={`tl-${story.id}-${at}`}>
                            <SmallCard
                              story={story}
                              timestampLabel={formatTimestamp(at).slice(11)}
                            />
                          </li>
                        ))}
                      </ul>
                    </li>
                  );
                });
              })()}
            </ul>
          </Section>
        </>
      )}

      <ReadingBackup onImported={refresh} />

      <footer className="mt-12 border-t border-[var(--color-border)] pt-6 text-center text-[11px] text-[var(--color-text-muted)]">
        <Link href="/privacy/" className="underline">
          개인정보 처리 안내
        </Link>
      </footer>

      <BottomNav />
    </main>
  );
}

function Section({
  id,
  title,
  count,
  icon,
  children,
}: {
  id?: string;
  title: string;
  count: number;
  icon: "bookmark" | "bookopen" | "star" | "chart" | "clock";
  children: React.ReactNode;
}) {
  if (count === 0) return null;
  return (
    <section id={id} className="mb-8 scroll-mt-4">
      <h2 className="mb-3 flex items-baseline gap-2 text-lg font-bold text-[var(--color-text)]">
        <SectionIcon name={icon} />
        {title}
        <span className="text-xs font-normal tabular-nums text-[var(--color-text-soft)]">{count}</span>
      </h2>
      {children}
    </section>
  );
}

function SectionIcon({
  name,
}: {
  name: "bookmark" | "bookopen" | "star" | "chart" | "clock";
}) {
  const stroke = "currentColor";
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" className="inline">
      {name === "bookmark" && (
        <path
          d="M6 2h12a1 1 0 011 1v19l-7-4-7 4V3a1 1 0 011-1z"
          stroke={stroke}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      )}
      {name === "bookopen" && (
        <path
          d="M2 6c4-1 6 0 10 2 4-2 6-3 10-2v13c-4-1-6 0-10 2-4-2-6-3-10-2V6zM12 8v13"
          stroke={stroke}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      )}
      {name === "star" && (
        <path
          d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"
          stroke={stroke}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      )}
      {name === "chart" && (
        <path
          d="M4 20V10M10 20V4M16 20v-7M22 20H2"
          stroke={stroke}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      )}
      {name === "clock" && (
        <>
          <circle cx="12" cy="12" r="9" stroke={stroke} strokeWidth="1.8" />
          <path
            d="M12 7v5l3 2"
            stroke={stroke}
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </>
      )}
    </svg>
  );
}

const CATEGORY_BG: Record<number, string> = {
  1: "bg-[var(--color-brand)]",
  2: "bg-rose-500",
};

function SmallCard({
  story,
  timestampLabel,
}: {
  story: StoryListItem;
  timestampLabel: string;
}) {
  const label = STORY_CATEGORY_LABEL[story.category] ?? "기타";
  const tags = parseHashTags(story.hashTagSubject).filter(
    (t) => t !== "웹툰" && t !== "영상"
  );
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const fullHref = `${basePath}/stories/${story.id}/`;
  return (
    <a
      href={fullHref}
      className="flex gap-3 py-1.5 transition active:scale-[0.99]"
    >
      <div className="relative w-[88px] h-[60px] shrink-0 overflow-hidden rounded-md bg-[var(--color-surface-alt)]">
        {story.thumbnail && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={story.thumbnail}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
            className="w-full h-full object-cover"
          />
        )}
        <span
          className={`absolute top-1 left-1 rounded text-white text-[9px] font-bold px-1 py-0.5 ${
            CATEGORY_BG[story.category] ?? "bg-slate-500"
          }`}
        >
          {label}
        </span>
      </div>
      <div className="flex-1 min-w-0 pt-0.5">
        <div className="flex items-baseline justify-between gap-2 mb-0.5">
          <p className="text-[10px] text-[var(--color-text-muted)] tabular-nums">
            {formatDate(story.openDt)}
          </p>
          <p className="text-[10px] text-[var(--color-brand-strong)] shrink-0 font-semibold">
            {timestampLabel}
          </p>
        </div>
        <h3 className="text-[14px] font-bold leading-tight line-clamp-1 mb-0.5 text-[var(--color-text)]">
          {story.subject}
        </h3>
        <p className="text-[11px] text-[var(--color-text-muted)] truncate">
          {tags.join(" · ") || " "}
        </p>
      </div>
    </a>
  );
}
