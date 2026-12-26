import Link from "next/link";
import { readingPath } from "@/lib/list-navigation";
import { episodeTitleInSeries } from "@/lib/series";
import type { ReadingItem } from "@/lib/story-selectors";

export function ReadingLink({ item, chaos = false }: { item: ReadingItem; chaos?: boolean }) {
  const { work, story, kind, readCount, fraction } = item;
  const resume = kind === "resume";
  const episode = episodeTitleInSeries(story.subject, work.label);
  const number = episode.match(/^\d+화/)?.[0];
  const action = resume ? "이어 읽기" : story.category === 2 ? "보기" : "읽기";
  return <Link href={readingPath(`/stories/${story.id}/`, chaos)} prefetch={false} className="shelf-resume-link">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={story.thumbnail} alt="" referrerPolicy="no-referrer" width={92} height={52}/>
    <div className="shelf-resume-detail">
      <strong>{work.label}</strong>
      <span className="shelf-resume-caption">
        <span>{number || episode} {resume ? <span className="resume-verb">{action}</span> : action}</span>
        <span>{resume ? Math.round(fraction * 100) + "%" : readCount ? `${readCount}/${work.episodes.length}편` : "다음 작품"}</span>
      </span>
      <div className="shelf-resume-track" aria-hidden="true">
        <span style={{ width: (resume ? fraction : readCount / work.episodes.length) * 100 + "%" }} />
      </div>
    </div>
  </Link>;
}
