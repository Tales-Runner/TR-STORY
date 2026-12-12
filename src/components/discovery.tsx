"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { features, getCharacters, seriesInfo } from "@/lib/discovery";
import { episodeTitleInSeries, type StorySeries } from "@/lib/series";
import { seriesPath } from "@/lib/series-pages";
import type { ReadingItem, SeriesCardData } from "@/lib/story-selectors";
import { rememberReadingCover } from "@/lib/use-reading-entry";
import { SeriesCard } from "./home-shell-parts";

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
  const [slide, setSlide] = useState(0);
  const cover = useRef<HTMLImageElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const available = features.flatMap((feature) => {
    const work = series.find(({ id }) => id === feature.id);
    return work && !queue.some(({ work: reading }) => reading.id === work.id) ? [{ work, feature }] : [];
  });
  if (available.length === 0) return null;
  const index = slide % available.length;
  const { work, feature } = available[index];
  const { years, format } = seriesInfo(work);
  const first = work.episodes.find((story) => story.hasImages);
  const href = seriesPath(work.id);
  const move = (by: number) => setSlide((index + by + available.length) % available.length);

  return <section className="featured" aria-label="작품 소개" aria-roledescription="슬라이드"
    onKeyDown={(event) => {
      if (event.key === "ArrowRight") move(1);
      if (event.key === "ArrowLeft") move(-1);
    }}>
    <Link key={work.id} href={href} prefetch={false} className="featured-art shelf-cover"
      aria-label={work.label + " 작품 정보"} onNavigate={() => rememberReadingCover(cover.current, href)}
      onTouchStart={(e) => {
        const touch = e.touches[0];
        start.current = e.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
      }}
      onTouchEnd={(e) => {
        if (!start.current) return;
        const dx = e.changedTouches[0].clientX - start.current.x;
        const dy = e.changedTouches[0].clientY - start.current.y;
        start.current = null;
        if (Math.abs(dx) > Math.max(Math.abs(dy) * 1.5, 46)) move(dx > 0 ? -1 : 1);
      }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={cover} src={work.representative.thumbnail} alt="" width={560} height={316} fetchPriority="high" referrerPolicy="no-referrer" />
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
        {first && <Link className="read-button" href={`/stories/${first.id}/`} prefetch={false}>
          {first.category === 2 ? "영상 보기" : "첫 화 읽기"} <span aria-hidden="true">→</span>
        </Link>}
        <Link href={href} prefetch={false} onNavigate={() => rememberReadingCover(cover.current, href)}>회차 목록</Link>
      </div>
      {available.length > 1 && <div className="feature-controls">
        <button type="button" aria-label="이전 작품" onClick={() => move(-1)}>‹</button>
        <span><b>{index + 1}</b> / {available.length}</span>
        <button type="button" aria-label="다음 작품" onClick={() => move(1)}>›</button>
      </div>}
    </div>
  </section>;
}

function Heading({ children, href, go }: { children: ReactNode; href: string; go?: (href: string) => void }) {
  return <div className="collection-heading">
    <h2>{children}</h2>
    <Link href={href} prefetch={false} onNavigate={go ? (event) => { event.preventDefault(); go(href); } : undefined}>전체 보기 <span aria-hidden="true">›</span></Link>
  </div>;
}

export function Discovery({ series, cards, queue, go }: {
  series: StorySeries[];
  cards: SeriesCardData[];
  queue: ReadingItem[];
  go: (href: string) => void;
}) {
  const recent = cards.filter((card) => !features.some((feature) => feature.id === card.id)).slice(0, 4);
  const chaos = cards.filter((card) => card.label.includes("카오스")).reverse();
  return <>
    {queue.length > 0 && <section className="home-queue">
      <Heading href="/me/">이어 읽기</Heading>
      <ul className="shelf-resume">{queue.slice(0, 3).map((item) => <li key={item.work.id}><ReadingLink item={item} /></li>)}</ul>
    </section>}
    <Spotlight series={series} queue={queue} />
    <section className="collection">
      <Heading href="/?page=stories" go={go}>최근 공개작</Heading>
      <ul className="shelf-grid">{recent.map((data, index) =>
        <li key={data.id}><SeriesCard data={data} showMatches={false} priority={index < 2} /></li>)}</ul>
    </section>
    <section className="collection">
      <Heading href="/?q=카오스&sort=asc" go={go}>카오스 공개 순서</Heading>
      <ol className="chronology">{chaos.map((data) =>
        <li key={data.id}>
          <time>{data.matches[0].openDt.slice(0, 4)}년</time>
          <SeriesCard data={data} showMatches={false} priority={false} />
        </li>)}</ol>
    </section>
  </>;
}

export function CharacterPicker({ choices, selected, choose }: {
  choices: ReturnType<typeof getCharacters>;
  selected: string;
  choose: (name: string) => void;
}) {
  return <div className="character-picker" role="group" aria-label="캐릭터 선택">
    {choices.map(({ name }) =>
      <button type="button" key={name} aria-pressed={selected === name} onClick={() => choose(name)}>{name}</button>)}
  </div>;
}
