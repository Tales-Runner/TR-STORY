import Link from "next/link";
import { readingPath } from "@/lib/list-navigation";
import { episodeTitleInSeries, previewScene, type StorySeries } from "@/lib/series";
import { seriesPath } from "@/lib/series-pages";
import type { getSeriesReadingAction } from "@/lib/story-selectors";

interface FeaturedCoverProps {
  item: StorySeries;
  reading: ReturnType<typeof getSeriesReadingAction> | undefined;
  active: boolean;
  chaos: boolean;
}

export function FeaturedCover({ item, reading, active, chaos }: FeaturedCoverProps) {
  const start = reading?.story ?? item.episodes.find(story => story.hasImages);
  const episode = start && episodeTitleInSeries(start.subject, item.label);
  const name = episode && !episode.startsWith(item.label) ? item.label + " " + episode : episode || item.label;
  const scene = previewScene(item);
  const academy = item.id === "라라in-테일즈-아카데미";
  const prefix = academy ? "라라 in" : item.label.startsWith("카오스 ") ? "카오스" :
    item.label === "시즌1 에필로그" ? "시즌 1" : "";
  const title = academy ? "테일즈 아카데미" : item.label.replace(/^(카오스|시즌1) /, "");
  return <Link className="feature-page" data-scene={scene.id}
    href={readingPath(start ? `/stories/${start.id}/` : seriesPath(item.id), chaos)} prefetch={false}
    aria-label={name + (!start ? " 회차 목록" : reading?.kind === "resume" ? " 이어보기" : "")}
    inert={!active} draggable={false}>
    <div className="feature-picture">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt="" src={scene.thumbnail} width={560} height={316} draggable={false}
        fetchPriority={active ? "high" : "low"} referrerPolicy="no-referrer"/>
    </div>
    <div className="feature-title">
      <h3>{prefix && <span>{prefix}</span>}{title}</h3>
    </div>
  </Link>;
}
