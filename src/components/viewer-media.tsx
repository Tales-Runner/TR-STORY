import type { StoryDetail } from "@/lib/types";
import { isSafeImageUrl, youtubeId } from "@/lib/format";
import { WebtoonImage } from "./webtoon-image";

export function ViewerMedia({
  story,
  isRead,
  onMarkRead,
  restoreThrough = -1,
}: {
  story: StoryDetail;
  isRead: boolean;
  onMarkRead: () => void;
  restoreThrough?: number;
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
        .map((img) => img.imageUrl)
        .filter(isSafeImageUrl)
        .map((src, i) => (
          <WebtoonImage
            key={`${story.id}-${i}`}
            src={src}
            alt={`${story.subject} - ${i + 1}`}
            panel={i}
            priority={i < 2 || i <= restoreThrough}
          />
        ))}
    </div>
  );
}
