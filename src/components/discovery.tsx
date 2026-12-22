"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { features, type getCharacters, seriesInfo } from "@/lib/discovery";
import { episodeTitleInSeries, type StorySeries } from "@/lib/series";
import { seriesPath } from "@/lib/series-pages";
import type { ReadingItem, SeriesCardData } from "@/lib/story-selectors";
import { rememberReadingCover } from "@/lib/use-reading-entry";
import { SeriesCard } from "./home-shell-parts";
import { CharacterShelf } from "./character-shelf";
import { useSelectionLine } from "./library-nav";
import type { HomeFilters } from "@/lib/list-navigation";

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
        <span>{number || episode} {action}</span>
        <span>{resume ? Math.round(fraction * 100) + "%" : `${readCount}/${work.episodes.length}편`}</span>
      </span>
      <div className="shelf-resume-track" aria-hidden="true">
        <span style={{ width: (resume ? fraction : readCount / work.episodes.length) * 100 + "%" }} />
      </div>
    </div>
    <span className="shelf-resume-arrow" aria-hidden="true">→</span>
  </Link>;
}

function Spotlight({ series, queue }: { series: StorySeries[]; queue: ReadingItem[] }) {
  const [slide, setSlide] = useState({ index: 0, direction: 1 });
  const cover = useRef<HTMLImageElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const available = features.flatMap((feature) => {
    const work = series.find(({ id }) => id === feature.id);
    return work ? [{ work, feature }] : [];
  });
  if (!available.length) return null;
  const index = slide.index % available.length;
  const { work, feature } = available[index];
  const { years, format } = seriesInfo(work);
  const reading = queue.find((item) => item.work.id === work.id);
  const first = reading?.story ?? work.episodes.find((story) => story.hasImages);
  const href = seriesPath(work.id);
  const move = (by: number) => {
    if (by) setSlide({ index: (index + by + available.length) % available.length, direction: Math.sign(by) });
  };

  return <section className="featured" aria-label="작품 소개" aria-roledescription="슬라이드"
    data-direction={slide.direction}
    onKeyDown={(event) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      move(event.key === "ArrowRight" ? 1 : -1);
    }}>
    <Link href={href} prefetch={false} className="featured-art shelf-cover"
      aria-label={work.label + " 작품 정보"} onNavigate={() => rememberReadingCover(cover.current, href)}
      onTouchStart={(e) => {
        const touch = e.touches[0];
        start.current = e.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
      }}
      onTouchCancel={() => { start.current = null; }}
      onTouchEnd={(e) => {
        if (!start.current) return;
        const dx = e.changedTouches[0].clientX - start.current.x;
        const dy = e.changedTouches[0].clientY - start.current.y;
        start.current = null;
        if (Math.abs(dx) > Math.max(Math.abs(dy) * 1.5, 46)) move(dx > 0 ? -1 : 1);
      }}>
      {available.map(({ work: item }, i) =>
        /* eslint-disable-next-line @next/next/no-img-element */
        <img key={item.id} ref={i === index ? cover : undefined} src={item.representative.thumbnail}
          data-active={i === index} alt="" width={560} height={316} fetchPriority={i === index ? "high" : "low"}
          draggable={false} referrerPolicy="no-referrer" />)}
    </Link>
    <div className="featured-info">
      <div aria-live="polite" aria-atomic="true">
        <div key={work.id} className="featured-copy">
          <p className="work-info"><span>{years}</span><span>{format}</span></p>
          <h1>{work.label}</h1>
          <blockquote>“{feature.quote}”</blockquote>
        </div>
      </div>
      <div className="featured-actions">
        {first && <Link className="read-button" href={`/stories/${first.id}/${reading ? "" : "?start=1"}`} prefetch={false}>
          {reading ? "이어 읽기" : first.category === 2 ? "영상 보기" : "첫 화 읽기"} <span aria-hidden="true">→</span>
        </Link>}
        <Link href={href} prefetch={false} onNavigate={() => rememberReadingCover(cover.current, href)}>회차 목록</Link>
      </div>
      {available.length > 1 && <div className="feature-controls">
        <button className="step" type="button" aria-label="이전 작품" onClick={() => move(-1)}>‹</button>
        {available.map(({ work: item }, i) =>
          <button className="feature-preview" key={item.id} type="button" aria-label={item.label + " 소개"}
            aria-pressed={i === index} onClick={() => move(i - index)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={item.representative.thumbnail} alt="" width={80} height={45} referrerPolicy="no-referrer" />
          </button>)}
        <button className="step" type="button" aria-label="다음 작품" onClick={() => move(1)}>›</button>
      </div>}
    </div>
  </section>;
}

const shelves = [
  ["first", "첫 공개순", "/?page=stories&sort=asc"],
  ["recent", "최신순", "/?page=stories"],
  ["chaos", "카오스 정주행", "/?q=카오스&sort=asc"],
] as const;

export function Discovery({ series, cards, queue, choices, shelf = "first", onShelf, go }: {
  series: StorySeries[];
  cards: SeriesCardData[];
  queue: ReadingItem[];
  choices: ReturnType<typeof getCharacters>;
  shelf: HomeFilters["shelf"] | "first";
  onShelf: (shelf: HomeFilters["shelf"]) => void;
  go: (href: string) => void;
}) {
  const tabs = useSelectionLine<HTMLDivElement>(shelf);
  const [, title, href] = shelves.find(([key]) => key === shelf)!;
  const works = shelf === "chaos" ? cards.filter((card) => card.label.includes("카오스")) : cards.slice(0, 4);
  return <>
    {queue.length > 0 && <section className="home-queue" aria-label="이어 읽기">
      <h2>이어 읽기</h2>
      <ul className="shelf-resume">{queue.slice(0, 3).map((item) => <li key={item.work.id}><ReadingLink item={item} /></li>)}</ul>
      <Link href="/me/" prefetch={false}>모두 보기</Link>
    </section>}
    <Spotlight series={series} queue={queue} />
    <section className="collection" aria-label="작품 둘러보기">
      <div className="collection-heading">
        <div ref={tabs} className="view-switch selection-line home-shelves" role="group" aria-label="작품 순서">
          {shelves.map(([key, label]) =>
            <button key={key} type="button" aria-pressed={key === shelf}
              onClick={() => onShelf(key === "first" ? undefined : key)}>{label}</button>)}
        </div>
        <Link href={href} prefetch={false} aria-label={title + " 전체 보기"}
          onNavigate={(e) => { e.preventDefault(); go(href); }}>전체 보기 <span aria-hidden="true">›</span></Link>
      </div>
      <ol key={shelf} className="shelf-grid sorted-list" aria-label={title}>{works.map((data, index) =>
        <li key={data.id}><SeriesCard data={data} showMatches={false} showYear
          reading={queue.find((item) => item.work.id === data.id)} priority={index < 2} /></li>)}</ol>
    </section>
    <CharacterShelf choices={choices} go={go} />
  </>;
}
