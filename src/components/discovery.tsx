"use client";

import type { ReadingRoute } from "@/lib/list-navigation";
import type { StorySeries } from "@/lib/series";
import { getSeasonReading, type ReadingItem } from "@/lib/story-selectors";
import { useFeaturedTrack } from "@/lib/use-featured-track";
import { FeaturedCover } from "./featured-cover";
import { FeaturedOrder, FeaturedRoutes } from "./featured-order";

interface SpotlightProps {
  route?: ReadingRoute;
  onSelect: (route: ReadingRoute) => void;
  series: StorySeries[];
  queue: ReadingItem[];
  readIds: Set<number>;
  progress: Map<number, number>;
  lastReadAt: Map<number, number>;
}

export function Spotlight({ series, queue, readIds, progress, lastReadAt, route, onSelect }: SpotlightProps) {
  const { works, initial, boundary, action, resumeIndex } = getSeasonReading(series, readIds, progress, lastReadAt, route);
  const chaos = route === "chaos";
  const { index, choose, reset, handlers, paused, setPaused, setHovered } = useFeaturedTrack(works.length, initial,
    next => {
      if (!chaos && (next < boundary) !== (index < boundary)) onSelect(next < boundary ? 1 : 2);
    });
  const first = index < boundary;
  const active = chaos ? "chaos" : first ? 1 : 2;
  function switchRoute(next: ReadingRoute) {
    if (active === next) return;
    if (chaos || next === "chaos") {
      reset();
      onSelect(next);
    } else {
      choose((next === 1 ? 0 : boundary) - index);
    }
  }
  const startIndex = first ? 0 : boundary;
  const visible = first ? works.slice(0, boundary) : works.slice(boundary);
  const total = visible.reduce((sum, item) => sum + item.episodes.length, 0);

  if (!works.length) return null;
  const work = works[index];
  return (
    <section className="featured" onPointerEnter={event => {
        if (event.pointerType === "mouse") setHovered(true);
      }} onPointerLeave={() => setHovered(false)} aria-label="정주행" data-series={work.id}
      onFocus={(event) => { if (event.target.matches(":focus-visible")) setPaused(true); }}>
      <div className="feature-heading">
        <h2>정주행</h2>
        <span>{visible.length}작품 {total}편</span>
      </div>
      <FeaturedRoutes active={active} onSelect={switchRoute} />
      <div className="feature-stage" onKeyDown={event => {
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        event.preventDefault();
        choose(event.key === "ArrowRight" ? 1 : -1);
        const stage = event.currentTarget;
        requestAnimationFrame(() => {
          stage.querySelector<HTMLElement>(".feature-page:not([inert])")?.focus({ preventScroll: true });
        });
      }}>
        <div className="feature-track" {...handlers}>
          {works.map((item, i) => (
            <FeaturedCover key={item.id} item={item} chaos={chaos} active={i === index}
              reading={i === resumeIndex ? action : queue.find(entry => entry.work === item)} />
          ))}
        </div>
      </div>
      <button type="button" className="feature-play" onClick={() => setPaused(!paused)}
        aria-label={paused ? "미리보기 자동 넘김 시작" : "미리보기 자동 넘김 정지"}>
        <span aria-hidden="true" data-paused={paused}/>
      </button>
      <FeaturedOrder works={visible} index={index - startIndex} route={active} onMove={choose} />
      <span className="sr-only" aria-live={paused ? "polite" : "off"}>{work.label}</span>
    </section>
  );
}
