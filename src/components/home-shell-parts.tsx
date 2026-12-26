"use client";

import type { ReadingItem } from "@/lib/story-selectors";
import { useRef } from "react";
import type React from "react";
import Link from "next/link";
import { episodeTitleInSeries, normalizeStoryText } from "@/lib/series";
import { readingPath } from "@/lib/list-navigation";
import { seriesPath } from "@/lib/series-pages";
import { useCoverLink } from "@/lib/use-reading-entry";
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
  );
}

const CATEGORY_BG: Record<number, string> = {
  1: "bg-[var(--color-brand)]",
  2: "bg-rose-500",
};

function EpisodeShortcut({ story, label, action, direct, chaos }: {
  story: StoryListItem;
  label: string;
  chaos: boolean;
  action?: string;
  direct?: boolean;
}) {
  const title = episodeTitleInSeries(story.subject, label);
  return (
    <Link href={story.hasImages ? readingPath(`/stories/${story.id}/`, chaos) : `${OFFICIAL_STORY_BASE}/${story.id}`}
      prefetch={false} className={direct ? "read-button direct-episode" : "shelf-shortcut"}>
      <span className="sr-only">{label} </span>
      {action && <strong>{action}</strong>}
      {direct ? <>{title} {story.category === STORY_CATEGORY.VIDEO || !story.hasImages ? "보기" : "읽기"}</> : <span>{title}</span>}
    </Link>
  );
}

export function SortSelect({ series, sort, onChange, disabled = false }: {
  series?: boolean;
  sort: "asc" | "desc";
  onChange: (sort: "asc" | "desc") => void;
  disabled?: boolean;
}) {
  return <select className="story-sort" aria-label="정렬" value={sort} title="정렬 기준" disabled={disabled}
    onChange={(event) => onChange(event.target.value === "desc" ? "desc" : "asc")}>
    <option value="asc">{series ? "첫 공개순" : "공개순"}</option>
    <option value="desc">최신순</option>
  </select>;
}

export function SeriesCard({ data, reading, showMatches, direct, priority, compact, chaos = false }: {
  data: SeriesCardData;
  chaos?: boolean;
  reading?: ReadingItem;
  compact?: boolean;
  showMatches: boolean;
  direct?: boolean;
  priority: boolean;
}) {
  const coverRef = useRef<HTMLImageElement>(null);
  const openCover = useCoverLink();
  const href = readingPath(seriesPath(data.id), chaos);
  const [first, ...others] = data.matches;
  const start = reading?.story ?? data.matches.find((story) => story.hasImages);
  const nextLabel = reading?.readCount ? "다음 회차" : "다음 작품";
  const video = start?.category === STORY_CATEGORY.VIDEO;
  const completed = data.readCount === data.totalCount;
  const action = reading?.kind === "resume" ? (video ? "이어 보기" : "이어 읽기")
    : reading ? nextLabel : completed ? (video ? "다시 보기" : "다시 읽기")
    : video ? "영상 보기" : data.count === 1 ? "바로 읽기" : "첫 화 읽기";
  const progress = completed ? "모두 읽음" : data.readCount + "편 읽음";
  return (
    <>
      <div className="shelf-tile">
        <Link href={href} prefetch={false} className="shelf-card"
          onNavigate={(event) => openCover(event, coverRef.current, href)}>
          <div className="shelf-cover">
            {data.representative.thumbnail && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img ref={coverRef} src={data.representative.thumbnail} width={560} height={316}
                loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : "auto"}
                referrerPolicy="no-referrer" alt="" className="h-full w-full object-contain" />
            )}
          </div>
          <div className="shelf-caption">
            <h3>{data.label}</h3>
            <p className="shelf-card-meta">
              <span>총 {data.totalCount}편</span>
              {data.count < data.totalCount && <span>{data.count}편 일치</span>}
              {!compact && data.readCount > 0 && <span className="shelf-card-reading">{progress}</span>}
            </p>
          </div>
        </Link>
        {!showMatches && start && <div className="cover-action">
          <Link href={readingPath(`/stories/${start.id}/`, chaos)} prefetch={false}>
            <span className="sr-only">{data.label} </span>{action}
          </Link>
        </div>}
      </div>
      {showMatches && first ? (
        <>
          <EpisodeShortcut story={first} label={data.label} direct={direct} chaos={chaos} />
          {others.length > 0 && (
            <details className="shelf-matches">
              <summary>일치한 회차 {others.length}편 더 보기</summary>
              {others.map((story) => <EpisodeShortcut key={story.id} story={story} label={data.label} chaos={chaos} />)}
            </details>
          )}
        </>
      ) : !compact && reading && data.matches.some((s) => s.id === reading.story.id) ? (
        <EpisodeShortcut story={reading.story} label={data.label} chaos={chaos} action={reading.kind === "resume" ? "이어서" : nextLabel} />
      ) : null}
    </>
  );
}

export function StoryRow({
  story,
  read,
  bookmark,
  progress,
  seriesLabel,
  seriesRead,
  seriesTotal,
  inSeries = false,
  chaos = false,
  onToggleBookmark,
}: {
  story: StoryListItem;
  read: boolean;
  bookmark: boolean;
  progress: number;
  seriesLabel: string | null;
  seriesRead: number;
  seriesTotal: number;
  inSeries?: boolean;
  chaos?: boolean;
  onToggleBookmark: (e: React.MouseEvent) => void;
}) {
  const label = STORY_CATEGORY_LABEL[story.category] ?? "기타";
  const title = inSeries && seriesLabel ? episodeTitleInSeries(story.subject, seriesLabel) : story.subject;
  const tags = inSeries ? [] : parseHashTags(story.hashTagSubject).filter((tag) =>
    tag !== "웹툰" && tag !== "영상" && !normalizeStoryText(title).includes(normalizeStoryText(tag)));
  const showSeriesProgress =
    !inSeries &&
    seriesLabel &&
    seriesTotal >= 2 &&
    seriesRead > 0;
  const hasImages = story.hasImages;
  const fullHref = hasImages
    ? readingPath(`/stories/${story.id}/`, chaos)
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
        className="story-row group flex min-w-0 flex-1 items-center gap-3 rounded-md py-3"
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
              공식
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
            className={`text-[15px] font-semibold leading-snug break-keep group-hover:text-[var(--color-brand)] ${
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
      </div>
    </div>
  );
}
