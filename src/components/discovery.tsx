"use client";

import Link from "next/link";
import { useRef } from "react";
import { seriesPath } from "@/lib/series-pages";
import { useCoverLink } from "@/lib/use-reading-entry";
import { useFeaturedTrack } from "@/lib/use-featured-track";
import { useSelectionLine } from "./library-nav";
import { episodeTitleInSeries, featuredIds, type StorySeries } from "@/lib/series";
import type { ReadingItem } from "@/lib/story-selectors";

export function ReadingLink({ item }: { item: ReadingItem }) {
  const { work, story, kind, readCount, fraction } = item;
  const resume = kind === "resume";
  const episode = episodeTitleInSeries(story.subject, work.label);
  const number = episode.match(/^\d+화/)?.[0];
  const action = resume ? "이어 읽기" : story.category === 2 ? "보기" : "읽기";
  return <Link href={`/stories/${story.id}/`} prefetch={false} className="shelf-resume-link">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={story.thumbnail} alt="" referrerPolicy="no-referrer" width={92} height={52}/>
    <div className="shelf-resume-detail">
      <strong>{work.label}</strong>
      <span className="shelf-resume-caption">
        <span>{number || episode} {resume ? <span className="resume-verb">{action}</span> : action}</span>
        <span>{resume ? Math.round(fraction * 100) + "%" : `${readCount}/${work.episodes.length}편`}</span>
      </span>
      <div className="shelf-resume-track" aria-hidden="true">
        <span style={{ width: (resume ? fraction : readCount / work.episodes.length) * 100 + "%" }} />
      </div>
    </div>
  </Link>;
}

export function ContinueReading({ queue }: { queue: ReadingItem[] }) {
  if (!queue.length) return null;
  return <section className="home-queue" aria-label="이어 읽기">
    <h2>이어 읽기</h2>
    <ul className="shelf-resume">
      {queue.slice(0, 3).map((item) => <li key={item.work.id}><ReadingLink item={item} /></li>)}
    </ul>
    {queue.length > 3 && <Link href="/me/" prefetch={false}>모두 보기</Link>}
  </section>;
}

export function Spotlight({ series, queue }: { series: StorySeries[]; queue: ReadingItem[] }) {
  const openCover = useCoverLink();
  const cover = useRef<HTMLImageElement>(null);
  const available = featuredIds.map((id) => series.find((work) => work.id === id))
    .filter((work) => work !== undefined);
  const { index, choose, handlers, paused, setPaused, setHovered } = useFeaturedTrack(available.length);
  const previews = useSelectionLine<HTMLDivElement>(String(index));
  if (!available.length) return null;
  const work = available[index];
  const reading = queue.find((item) => item.work.id === work.id);
  const first = reading?.story ?? work.episodes.find((story) => story.hasImages);
  const href = seriesPath(work.id);

  return <section className="featured" aria-label="작품 소개" aria-roledescription="슬라이드"
    data-series={work.id}
    onPointerEnter={(event) => { if (event.pointerType === "mouse") setHovered(true); }}
    onPointerLeave={() => setHovered(false)}
    onFocus={(event) => { if (event.target.matches(":focus-visible")) setPaused(true); }}
    onKeyDown={(event) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      const step = event.key === "ArrowRight" ? 1 : -1;
      choose(step);
      const group = previews.current;
      if (group?.contains(event.target as Node)) {
        const next = (index + step + available.length) % available.length;
        group.querySelectorAll<HTMLButtonElement>(".feature-preview")[next]?.focus({ preventScroll: true });
      }
    }}>
    <Link href={href} prefetch={false} className="featured-art shelf-cover"
      aria-label={work.label + " 작품 정보"} onNavigate={(event) => openCover(event, cover.current, href)}
      {...handlers}>
      {available.map((item, i) =>
        /* eslint-disable-next-line @next/next/no-img-element */
        <img key={item.id} ref={i === index ? cover : undefined} src={item.representative.thumbnail}
          data-active={i === index} alt="" width={560} height={316} fetchPriority={i === index ? "high" : "low"}
          draggable={false} referrerPolicy="no-referrer" />)}
    </Link>
    <div className="featured-info">
      <div aria-live={paused ? "polite" : "off"} aria-atomic="true">
        <div className="featured-copy">
          <p className="work-info">총 {work.episodes.length}편</p>
          <h2>{work.label}</h2>
        </div>
      </div>
      <div className="featured-actions">
        {first && <Link className="read-button" href={`/stories/${first.id}/`} prefetch={false}>
          {reading ? "이어 읽기" : first.category === 2 ? "영상 보기" : "첫 화 읽기"}
        </Link>}
        <Link href={href} prefetch={false} onNavigate={(event) => openCover(event, cover.current, href)}>회차 목록</Link>
      </div>
      {available.length > 1 && <div ref={previews} className="feature-controls selection-line">
        {available.map((item, i) =>
          <button className="feature-preview" key={item.id} type="button" aria-label={item.label + " 소개"}
            title={item.label} aria-pressed={i === index} onClick={() => choose(i - index)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={item.representative.thumbnail} alt="" width={80} height={45} referrerPolicy="no-referrer" />
          </button>)}
        <button className="feature-playback" type="button" onClick={() => setPaused(!paused)}
          aria-label={paused ? "자동 넘김 시작" : "자동 넘김 정지"}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
            <path d={paused ? "M4 2 14 8 4 14Z" : "M3 2h3.5v12H3zM9.5 2H13v12H9.5z"} />
          </svg>
        </button>
      </div>}
    </div>
  </section>;
}
