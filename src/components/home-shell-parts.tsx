"use client";

import { useRef } from "react";
import type React from "react";
import Link from "next/link";
import { episodeTitleInSeries } from "@/lib/series";
import { seriesPath } from "@/lib/series-pages";
import { rememberReadingCover } from "@/lib/use-reading-entry";
import { formatDate, parseHashTags } from "@/lib/format";
import { PROGRESS } from "@/lib/progress";
import { STORY_CATEGORY, STORY_CATEGORY_LABEL } from "@/lib/types";
import type { StoryListItem } from "@/lib/types";
import type { SeriesCardData } from "@/lib/story-selectors";

const OFFICIAL_STORY_BASE = "https://tr.game.onstove.com/archive/trstory";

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
    <div className="relative min-w-0">
      <select
        aria-label={ariaLabel}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="shelf-select"
        data-selected={nonDefault || undefined}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <svg
        aria-hidden="true"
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

function EpisodeShortcut({ story, label, resume = false }: {
  story: StoryListItem;
  label: string;
  resume?: boolean;
}) {
  const title = episodeTitleInSeries(story.subject, label);
  return (
    <Link href={story.hasImages ? `/stories/${story.id}/` : `${OFFICIAL_STORY_BASE}/${story.id}`}
      prefetch={false} className="shelf-shortcut">
      <span className="sr-only">{label} </span>
      {resume && <strong>이어 읽기</strong>}
      <span>{title}</span>
      <span aria-hidden="true">{story.hasImages ? "→" : "↗"}</span>
    </Link>
  );
}

export function SeriesCard({ data, reading, showMatches, priority }: {
  data: SeriesCardData;
  reading?: StoryListItem;
  showMatches: boolean;
  priority: boolean;
}) {
  const coverRef = useRef<HTMLImageElement>(null);
  const href = seriesPath(data.id);
  const videos = data.matches.filter((story) => story.category === STORY_CATEGORY.VIDEO).length;
  const webtoons = data.count - videos;
  const [first, ...others] = data.matches;
  const progress = data.readCount === data.totalCount ? "모두 읽음" : `${data.readCount}/${data.totalCount}편 읽음`;
  return (
    <>
      <Link href={href} prefetch={false} className="shelf-card"
        onNavigate={() => rememberReadingCover(coverRef.current, href)}>
        <div className="shelf-cover">
          {data.representative.thumbnail && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img ref={coverRef} src={data.representative.thumbnail} width={560} height={316}
              loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"}
              referrerPolicy="no-referrer" alt="" className="h-full w-full object-contain" />
          )}
        </div>
        <div className="shelf-caption">
          <h3>{data.label}<span aria-hidden="true">→</span></h3>
          <p className="shelf-card-meta">
            {data.count < data.totalCount && <span>전체 {data.totalCount}편 중</span>}
            {webtoons > 0 && <span>웹툰 {webtoons}편</span>}
            {videos > 0 && <span>영상 {videos}편</span>}
            {data.readCount > 0 && <span className="shelf-card-reading">{progress}</span>}
          </p>
        </div>
      </Link>
      {showMatches && first ? (
        <>
          <EpisodeShortcut story={first} label={data.label} />
          {others.length > 0 && (
            <details className="shelf-matches">
              <summary>일치한 회차 {others.length}편 더 보기</summary>
              {others.map((story) => <EpisodeShortcut key={story.id} story={story} label={data.label} />)}
            </details>
          )}
        </>
      ) : reading && data.matches.some((s) => s.id === reading.id) ? (
        <EpisodeShortcut story={reading} label={data.label} resume />
      ) : null}
    </>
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
  const tags = inSeries ? [] : parseHashTags(story.hashTagSubject).filter((tag) => tag !== "웹툰" && tag !== "영상");
  const showSeriesProgress =
    !inSeries &&
    seriesLabel &&
    seriesTotal >= 2 &&
    seriesRead > 0;
  const hasImages = story.hasImages;
  const fullHref = hasImages
    ? `/stories/${story.id}/`
    : `${OFFICIAL_STORY_BASE}/${story.id}`;
  const isVideo = story.category === STORY_CATEGORY.VIDEO;
  return (
    <div className="flex items-center gap-1">
      <Link
        prefetch={false}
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
            <p className="mt-0.5 truncate text-xs text-[var(--color-text-soft)]">{tags.join(", ")}</p>
          )}
          <p className="mt-1 flex flex-wrap gap-x-3 text-xs tabular-nums text-[var(--color-text-soft)]">
            {inSeries && isVideo && <span>영상</span>}
            <time>{formatDate(story.openDt)}</time>
            {read && <span>읽음</span>}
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
      </Link>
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
