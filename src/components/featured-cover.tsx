import Link from "next/link";
import type { FeaturedPreview } from "@/lib/featured-preview";
import { readingPath } from "@/lib/list-navigation";
import { previewScene } from "@/lib/series";
import { seriesPath } from "@/lib/series-pages";

interface FeaturedCoverProps {
  preview: FeaturedPreview;
  active: boolean;
  chaos: boolean;
}

export function FeaturedCover({ preview, active, chaos }: FeaturedCoverProps) {
  const { work: item, start, title: episode, action } = preview;
  const scene = previewScene(item);
  const academy = item.id === "라라in-테일즈-아카데미";
  const prefix = academy ? "라라 in" : item.label.startsWith("카오스 ") ? "카오스" :
    item.label === "시즌1 에필로그" ? "시즌 1" : "";
  const title = academy ? "테일즈 아카데미" : item.label.replace(/^(카오스|시즌1) /, "");
  return <Link className="feature-page" data-scene={scene.id}
    href={readingPath(start ? `/stories/${start.id}/` : seriesPath(item.id), chaos)} prefetch={false}
    aria-label={[item.label, action, episode].filter(Boolean).join(" ")}
    inert={!active} draggable={false}>
    <div className="feature-picture">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img alt="" src={scene.thumbnail} width={560} height={316} draggable={false}
        fetchPriority={active ? "high" : "low"} referrerPolicy="no-referrer"/>
    </div>
    <div className="feature-title">
      <h3>{prefix && <span>{prefix}</span>}{title}</h3>
      {(action || episode) && <p className="feature-caption">
        {action && <strong>{action}</strong>}
        {episode && <span>{episode}</span>}
      </p>}
    </div>
  </Link>;
}
