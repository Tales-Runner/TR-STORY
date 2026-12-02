"use client";

import type React from "react";
import Link from "next/link";
import { episodeTitleInSeries, SERIES_TAG_TO_LABEL } from "@/lib/series";
import { seriesPath } from "@/lib/series-pages";
import { formatDate, parseHashTags } from "@/lib/format";
import { PROGRESS } from "@/lib/progress";
import { STORY_CATEGORY, STORY_CATEGORY_LABEL } from "@/lib/types";
import type { StoryListItem } from "@/lib/types";
import type { SeriesCardData } from "@/lib/story-selectors";

const OFFICIAL_STORY_BASE = "https://tr.game.onstove.com/archive/trstory";

export function StatusToggle({
  active,
  onClick,
  accent,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  accent: "dark" | "amber";
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  const activeCls =
    accent === "amber"
      ? "bg-amber-400 text-white"
      : "bg-[var(--color-text)] text-white";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium min-h-[32px] transition-colors ${
        active
          ? activeCls
          : "bg-[var(--color-surface-alt)] text-[var(--color-text-soft)] hover:bg-[var(--color-border)]"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

export function ViewTab({
  active,
  onClick,
  count,
  children,
}: {
  active: boolean;
  onClick: () => void;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`relative inline-flex min-h-11 min-w-11 shrink-0 items-center gap-1 text-sm transition-colors ${
        active
          ? "text-[var(--color-text)]"
          : "text-[var(--color-text-soft)] hover:text-[var(--color-text)]"
      }`}
    >
      <span className={active ? "font-semibold" : "font-normal"}>{children}</span>
      <span className="sr-only text-xs tabular-nums text-[var(--color-text-soft)] sm:not-sr-only">{count}</span>
      {active && (
        <span
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-0.5 bg-[var(--color-text)]"
        />
      )}
    </button>
  );
}

export function FilterSelect({
  value,
  onChange,
  options,
  ariaLabel,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  ariaLabel: string;
}) {
  const nonDefault = value !== "all";
  return (
    <div className="relative shrink-0">
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`appearance-none rounded-full pl-3 pr-7 py-1.5 text-xs font-medium min-h-[32px] cursor-pointer focus:outline-none focus:ring-1 focus:ring-[var(--color-text)]/20 ${
          nonDefault
            ? "bg-[var(--color-text)] text-white"
            : "bg-[var(--color-surface-alt)] text-[var(--color-text-soft)] hover:bg-[var(--color-border)]"
        }`}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <svg
        width="10"
        height="10"
        viewBox="0 0 16 16"
        fill="none"
        className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
      >
        <path
          d="M4 6l4 4 4-4"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

const CATEGORY_BG: Record<number, string> = {
  1: "bg-[var(--color-brand)]",
  2: "bg-rose-500",
};

// 가로 원화에서 세로 표지에 남길 구도. 검색으로 대표 회차가 바뀌면 그 회차의 값을 쓴다.
const COVER_POSITION: Partial<Record<number, number>> = {
  61: 5,    // 도화연가, 왼쪽 인물의 눈
  75: 96,   // 차원관리국, 오른쪽 인물
  85: 95,   // 저승컴퍼니, 책을 든 인물
  119: 15,  // 테일즈 드림
  143: 17,  // 언더월드
  156: 4,   // 테일즈 시크릿
  161: 63,  // 체이서, 그 후 이야기
  162: 4,   // 이매망량
  173: 68,  // 라라의 이야기
  174: 80,  // 하랑의 이야기
  175: 67,  // 라라in 테일즈 아카데미
  181: 9,   // 시즌1 에필로그
  217: 14,  // 카오스 냉기의 얼음산맥, 달
  229: 79,  // 카오스 제너레이션
  238: 75,  // 캐릭터 스토리, 마키
  256: 24,  // 라스트 카오스, 책상 앞 인물
  265: 57,  // 테일즈 아틀리에
};

export function SeriesCard({
  data,
  inProgress,
}: {
  data: SeriesCardData;
  inProgress: boolean;
}) {
  const isVideo = data.sampleStory.category === STORY_CATEGORY.VIDEO;
  let readingLabel = `${data.totalCount}편`;
  if (data.readCount === data.totalCount) readingLabel += " 완독";
  else if (data.readCount > 0) readingLabel = `${data.readCount} / ${data.totalCount}편 읽음`;
  else if (inProgress) readingLabel += " · 읽는 중";
  return (
    <Link
      href={seriesPath(data.label)}
      prefetch={false}
      className="group block w-full rounded-sm text-left focus-visible:outline-2 focus-visible:outline-offset-4"
    >
      <div className="relative aspect-[3/4] overflow-hidden rounded-[3px] bg-[var(--color-surface-alt)]">
        {data.latestThumbnail && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={data.latestThumbnail}
            alt=""
            width={560}
            height={316}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
            className="h-full w-full object-cover"
            style={{ objectPosition: `${COVER_POSITION[data.sampleStory.id] ?? 50}% center` }}
          />
        )}
        {isVideo && (
          <div
            className="absolute bottom-2 right-2 pointer-events-none"
            aria-hidden
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-black/65">
              <svg
                width="13"
                height="13"
                viewBox="0 0 24 24"
                fill="currentColor"
                className="ml-0.5 text-white"
              >
                <path d="M8 5v14l11-7z" />
              </svg>
            </span>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 pt-2">
        <h2 className="min-w-0 break-keep text-base font-semibold leading-snug tracking-tight text-[var(--color-text)] group-hover:underline underline-offset-4">
          {data.label}
        </h2>
        <p className="text-xs leading-snug tabular-nums text-[var(--color-text-soft)]">
          {readingLabel}
          {data.count < data.totalCount && ` · ${data.count}편 일치`}
        </p>
      </div>
    </Link>
  );
}

export function StoryRow({
  story,
  read,
  bookmark,
  favorite,
  progress,
  seriesLabel,
  seriesRead,
  seriesTotal,
  inSeries = false,
  onToggleBookmark,
  onToggleFavorite,
}: {
  story: StoryListItem;
  read: boolean;
  bookmark: boolean;
  favorite: boolean;
  progress: number;
  seriesLabel: string | null;
  seriesRead: number;
  seriesTotal: number;
  inSeries?: boolean;
  onToggleBookmark: (e: React.MouseEvent) => void;
  onToggleFavorite: (e: React.MouseEvent) => void;
}) {
  const label = STORY_CATEGORY_LABEL[story.category] ?? "기타";
  const title = inSeries && seriesLabel ? episodeTitleInSeries(story.subject, seriesLabel) : story.subject;
  const tags = parseHashTags(story.hashTagSubject).filter(
    (tag) => tag !== "웹툰" && tag !== "영상" && (!inSeries || (SERIES_TAG_TO_LABEL[tag] ?? tag) !== seriesLabel)
  );
  const showSeriesProgress =
    !inSeries &&
    seriesLabel &&
    seriesTotal >= 2 &&
    seriesRead > 0;
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const hasImages = story.hasImages;
  const fullHref = hasImages
    ? `${basePath}/stories/${story.id}/`
    : `${OFFICIAL_STORY_BASE}/${story.id}`;
  const isVideo = story.category === STORY_CATEGORY.VIDEO;
  return (
    <div className="flex items-center gap-1">
      <a
        href={fullHref}
        {...(!hasImages
          ? { target: "_blank", rel: "noreferrer noopener" }
          : null)}
        className="group flex min-w-0 flex-1 items-center gap-3 rounded-md py-3"
      >
        <div className="relative aspect-[560/316] w-[88px] shrink-0 overflow-hidden rounded-md bg-[var(--color-surface-alt)] sm:w-[104px]">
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
              className={`h-full w-full object-contain ${
                read ? "grayscale opacity-50" : ""
              }`}
            />
          )}
          {isVideo && (
            <div
              className="absolute inset-0 flex items-center justify-center pointer-events-none"
              aria-hidden
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-black/60">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="ml-0.5 text-white"
                >
                  <path d="M8 5v14l11-7z" />
                </svg>
              </span>
            </div>
          )}
          {!inSeries && (
            <span className={`absolute top-1 left-1 rounded px-1 text-[10px] font-semibold text-white ${CATEGORY_BG[story.category] ?? "bg-slate-500"}`}>
              {label}
            </span>
          )}
          {!hasImages && (
            <span
              className="absolute bottom-1 left-1.5 rounded-md bg-black/55 px-1 py-[1px] text-[9px] font-bold text-white"
              title="이 회차는 공식 페이지에서만 볼 수 있어요"
            >
              ↗ 공식
            </span>
          )}
          {progress > PROGRESS.NOISE_FLOOR && progress < PROGRESS.BAR_MAX && !read && (
            <div className="absolute inset-x-0 bottom-0 h-[3px] bg-black/20" aria-hidden>
              <div className="h-full bg-[var(--color-brand)]" style={{ width: `${Math.round(progress * 100)}%` }} />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <h3
            className={`text-[15px] font-semibold leading-snug group-hover:underline underline-offset-4 ${
              read ? "text-[var(--color-text-soft)]" : "text-[var(--color-text)]"
            }`}
          >
            {title}
          </h3>
          {tags.length > 0 && (
            <p className="mt-0.5 truncate text-xs text-[var(--color-text-soft)]">{tags.join(" · ")}</p>
          )}
          <p className="mt-1 text-xs tabular-nums text-[var(--color-text-soft)]">
            {inSeries && isVideo && "영상 · "}
            {formatDate(story.openDt)}
            {read && " · 읽음"}
          </p>
          {showSeriesProgress && (
            <div className="mt-1.5 flex items-center gap-1.5">
              <span className="text-[10px] text-[var(--color-text-muted)] shrink-0 truncate max-w-[88px]">
                {seriesLabel}
              </span>
              <div
                className="flex-1 h-1 rounded-full bg-[var(--color-brand-soft)] overflow-hidden"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={seriesTotal}
                aria-valuenow={seriesRead}
                aria-label={`${seriesLabel} 진행률 ${seriesRead}/${seriesTotal}`}
              >
                <div
                  className="h-full bg-[var(--color-brand)]"
                  style={{ width: `${(seriesRead / seriesTotal) * 100}%` }}
                />
              </div>
              <span className="text-[10px] text-[var(--color-brand-strong)] tabular-nums shrink-0 font-semibold">
                {seriesRead}/{seriesTotal}
              </span>
            </div>
          )}
        </div>
      </a>
      <div className="flex shrink-0 items-center">
        <button
          onClick={onToggleBookmark}
          aria-label={`${title} ${bookmark ? "책갈피 해제" : "책갈피"}`}
          aria-pressed={bookmark}
          title={bookmark ? "책갈피 해제" : "책갈피로 표시"}
          className={`inline-flex h-11 w-11 items-center justify-center transition-colors ${
            bookmark
              ? "text-[var(--color-brand)]"
              : "text-[var(--color-text-muted)] hover:text-[var(--color-text-soft)]"
          }`}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill={bookmark ? "currentColor" : "none"}
          >
            <path
              d="M6 2h12a1 1 0 011 1v19l-7-4-7 4V3a1 1 0 011-1z"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <button
          onClick={onToggleFavorite}
          aria-label={`${title} ${favorite ? "즐겨찾기 해제" : "즐겨찾기"}`}
          aria-pressed={favorite}
          title={favorite ? "즐겨찾기 해제" : "즐겨찾기"}
          className={`inline-flex h-11 w-11 items-center justify-center transition-colors ${
            favorite
              ? "text-amber-500"
              : "text-[var(--color-text-muted)] hover:text-[var(--color-text-soft)]"
          }`}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill={favorite ? "currentColor" : "none"}
          >
            <path
              d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
    </div>
  );
}
