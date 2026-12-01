"use client";

import { useEffect } from "react";
import Link from "next/link";
import type { StoryListItem } from "@/lib/types";
import { useReadStatus } from "@/lib/use-read-status";
import { getContinueReading } from "@/lib/story-selectors";
import { readListReturn, rememberList } from "@/lib/list-navigation";
import { StoryRow } from "./home-shell-parts";
import { BottomNav } from "./bottom-nav";

export function SeriesShell({ label, stories }: { label: string; stories: StoryListItem[] }) {
  const { readIds, bookmarkIds, favoriteIds, progress, lastReadAt, ready, toggleBookmark, toggleFavorite } = useReadStatus();
  const first = stories.find((story) => story.hasImages);
  const resume = getContinueReading(stories, progress, lastReadAt, 1)[0];
  const readCount = stories.filter((story) => readIds.has(story.id)).length;

  useEffect(() => {
    if (!ready) return;
    const saved = readListReturn();
    if (!saved || saved.href !== window.location.pathname + window.location.search) return;
    const frame = requestAnimationFrame(() => window.scrollTo(0, saved.scrollY));
    return () => cancelAnimationFrame(frame);
  }, [ready]);

  return <main className="mx-auto max-w-[900px] px-4 pb-28 pt-3 sm:pt-6" onClickCapture={(event) => {
    if ((event.target as Element).closest("a")?.getAttribute("href")?.includes("/stories/")) rememberList(stories.length);
  }}>
    <header className="mb-6 space-y-3">
      <Link href="/" className="inline-flex min-h-11 items-center gap-2 text-sm text-[var(--color-text-soft)] underline-offset-4 hover:underline">
        <span aria-hidden="true">←</span> 전체 시리즈
      </Link>
      <h1 className="text-2xl font-bold leading-tight sm:text-3xl">{label}</h1>
      <div className="flex flex-wrap gap-2">
        {resume && <Link href={`/stories/${resume.id}/`} prefetch={false}
          className="rounded-lg bg-[var(--color-brand)] px-4 py-3 text-sm font-semibold text-white">
          이어 읽기 · {Math.round((progress.get(resume.id) ?? 0) * 100)}%
        </Link>}
        {first && <Link href={`/stories/${first.id}/?start=1`} prefetch={false}
          className="rounded-lg bg-[var(--color-brand-soft)] px-4 py-3 text-sm font-semibold text-[var(--color-brand-strong)]">
          처음부터 읽기
        </Link>}
      </div>
    </header>
    <section aria-labelledby="series-episodes">
      <h2 id="series-episodes" className="flex items-baseline gap-2 border-b border-[var(--color-border)] pb-2 text-base font-semibold">
        전체 회차
        <span className="text-sm font-normal tabular-nums text-[var(--color-text-soft)]">
          {stories.length}편{readCount > 0 && ` · ${readCount}편 읽음`}
        </span>
      </h2>
      <ol className="grid grid-cols-1 gap-x-6 divide-y divide-[var(--color-border)] sm:grid-cols-2 sm:divide-y-0">
        {stories.map((story) => <li key={story.id}>
          <StoryRow story={story} read={readIds.has(story.id)} bookmark={bookmarkIds.has(story.id)}
            favorite={favoriteIds.has(story.id)} progress={progress.get(story.id) ?? 0}
            seriesLabel={label} seriesRead={readCount} seriesTotal={stories.length} inSeries
            onToggleBookmark={() => { void toggleBookmark(story.id); }}
            onToggleFavorite={() => { void toggleFavorite(story.id); }} />
        </li>)}
      </ol>
    </section>
    <p className="mt-8 text-xs leading-relaxed text-[var(--color-text-soft)]">
      비공식 뷰어 · 콘텐츠 권리: RHAON Entertainment 및 Blomics
    </p>
    <BottomNav />
  </main>;
}
