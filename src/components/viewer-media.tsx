import { memo } from "react";
import type { StoryDetail } from "@/lib/types";
import type { PanelLoadPlan } from "@/lib/viewer-images";
import { isSafeImageUrl, youtubeId } from "@/lib/format";
import { WebtoonImage } from "./webtoon-image";

export const ViewerMedia = memo(function ViewerMedia({
  story,
  isRead,
  onMarkRead,
  panelPlan,
}: {
  story: StoryDetail;
  isRead: boolean;
  onMarkRead: () => void;
  panelPlan: PanelLoadPlan | null;
}) {
  const vid = story.category === 2 ? youtubeId(story.images[0]?.movieUrl) : null;

  if (vid) {
    return (
      <div className="p-4" onClick={(e) => e.stopPropagation()}>
        <div className="aspect-video rounded-xl overflow-hidden bg-black">
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${vid}`}
            className="h-full w-full"
            title={story.subject}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
        <button
          type="button"
          disabled={isRead}
          onClick={onMarkRead}
          className="mt-3 min-h-11 rounded-lg border border-white/30 px-4 text-sm text-white disabled:border-transparent disabled:text-white/60"
        >
          {isRead ? "시청 완료됨" : "시청 완료로 표시"}
        </button>
      </div>
    );
  }

  return (
    <div className="w-full">
      {story.images
        .flatMap(({ imageUrl, width, height }) => isSafeImageUrl(imageUrl) ? [{ src: imageUrl, width, height }] : [])
        .map(({ src, width, height }, i) => (
          <WebtoonImage
            key={`${story.id}-${i}`}
            src={src}
            width={width}
            height={height}
            alt={`${story.subject} - ${i + 1}`}
            panel={i}
            plan={panelPlan}
          />
        ))}
    </div>
  );
});
