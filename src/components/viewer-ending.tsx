import Link from "next/link";
import type { StoryListItem } from "@/lib/types";
import type { getRelatedWorks } from "@/lib/discovery";
import { readingPath } from "@/lib/list-navigation";
import { seriesPath } from "@/lib/series-pages";
import { episodeTitleInSeries } from "@/lib/series";

export function ViewerEnding({
  storyId,
  next,
  isRead,
  pendingPanel,
  seriesHref,
  chaos,
  nextWork,
  seriesName,
}: {
  storyId: number;
  next: StoryListItem | null;
  isRead: boolean;
  pendingPanel: number | "loading" | null;
  seriesHref: string;
  chaos: boolean;
  nextWork?: ReturnType<typeof getRelatedWorks>[number];
  seriesName: string;
}) {
  return (
    <div
      className="viewer-ending"
      onClick={(e) => e.stopPropagation()}
    >
      {pendingPanel === "loading" && (
        <p role="status" className="mb-3 text-sm text-white/80">남은 이미지를 불러오는 중이에요</p>
      )}
      {typeof pendingPanel === "number" && (
        <button type="button" className="mb-3 min-h-11 text-sm text-white underline underline-offset-4"
          onClick={(event) => {
            const panel = event.currentTarget.closest('[role="dialog"]')?.querySelector(`[data-panel="${pendingPanel}"]`);
            panel?.scrollIntoView({ block: "center" });
            panel?.querySelector("button")?.focus({ preventScroll: true });
          }}>
          불러오지 못한 {pendingPanel + 1}번째 이미지로 이동
        </button>
      )}
      {next ? (
        <Link href={readingPath(`/stories/${next.id}/`, chaos)} prefetch={false} className="ending-next ending-preview">
          {next.thumbnail && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={next.thumbnail} width={108} height={61} alt="" loading="lazy" referrerPolicy="no-referrer" />
          )}
          <span>
            <small>다음 회차</small>
            <strong>{episodeTitleInSeries(next.subject, seriesName)}</strong>
          </span>
        </Link>
      ) : nextWork ? (
        <Link href={readingPath(nextWork.adjacentEpisodeId ? `/stories/${nextWork.adjacentEpisodeId}/` : seriesPath(nextWork.id), chaos)} prefetch={false} className="ending-next ending-preview">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={nextWork.cover} width={108} height={61} alt="" loading="lazy" referrerPolicy="no-referrer" />
          <span>
            <small>{nextWork.caption}</small>
            <strong>{nextWork.label}</strong>
          </span>
        </Link>
      ) : (
        <p className="text-sm text-white/70">마지막 회차입니다</p>
      )}
      <div className="flex items-center justify-center gap-3 pt-2">
        <Link href={seriesHref} prefetch={false} className={next || nextWork ? "ending-link" : "ending-next px-4"}>
          {seriesName} 회차 목록
        </Link>
        <a
          href={`https://tr.game.onstove.com/archive/trstory/${storyId}`}
          target="_blank"
          rel="noreferrer noopener"
          className="ending-link"
          title="STOVE 공식 페이지의 이 회차에서 댓글 보기"
        >
          공식 댓글
        </a>
        {isRead && <span className="text-xs text-white/40">읽음</span>}
      </div>
    </div>
  );
}
