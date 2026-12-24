import "../viewer.css";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  fetchStoryDetail,
  fetchStoryList,
  listAllIds,
} from "@/lib/api";
import { getStoryNavigation } from "@/lib/story-selectors";
import { isSafeImageUrl } from "@/lib/format";
import { StoryViewer } from "@/components/story-viewer";
import { siteUrl } from "@/lib/constants";
import { getRelatedWorks } from "@/lib/discovery";
import { getStorySeries, seriesForStory } from "@/lib/series";
import { seriesPath } from "@/lib/series-pages";
import { JsonLd } from "@/components/json-ld";
import { STORY_CATEGORY_LABEL } from "@/lib/types";

export function generateStaticParams() {
  return listAllIds().map((id) => ({ id: String(id) }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const detail = await fetchStoryDetail(Number(id)).catch(() => null);
  if (!detail) return { title: "TR Story" };
  const tags = detail.hashTagSubject
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const contentType = STORY_CATEGORY_LABEL[detail.category] ?? "스토리";
  const title = `${detail.subject} | 테일즈런너 ${contentType}`;
  const description = `테일즈런너 ${contentType} ‘${detail.subject}’. ${tags.length ? tags.join(" · ") + ". " : ""}시리즈 회차 목록, 이어 읽기와 책갈피를 제공하는 테런 스토리 비공식 모바일 뷰어.`;
  const canonical = siteUrl(`/stories/${detail.id}/`);
  return {
    title,
    description,
    keywords: ["테일즈런너", "테런", ...tags, detail.subject],
    alternates: { canonical },
    openGraph: {
      type: "article",
      title,
      description,
      url: canonical,
      images: detail.thumbnail
        ? [{ url: detail.thumbnail, alt: detail.subject }]
        : undefined,
      publishedTime: detail.openDt
        ? `${detail.openDt.slice(0, 4)}-${detail.openDt.slice(4, 6)}-${detail.openDt.slice(6, 8)}`
        : undefined,
    },
    twitter: {
      card: detail.thumbnail ? "summary_large_image" : "summary",
      title,
      description,
      images: detail.thumbnail ? [detail.thumbnail] : undefined,
    },
  };
}

export default async function StoryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const n = Number(id);
  if (!Number.isFinite(n)) notFound();

  const [detail, list] = await Promise.all([
    fetchStoryDetail(n),
    fetchStoryList().catch(() => []),
  ]);
  if (!detail) notFound();

  // 회차 목록은 작품별로 유지하고 정주행 경계에서만 이웃 작품을 연결한다.
  const { siblings, yearLabel } = getStoryNavigation(detail, list);

  // Next 회차의 첫 1~2 패널을 prefetch 후보로 전달 (이어 읽기 체감 속도용).
  const idx = siblings.findIndex((s) => s.id === n);
  const nextSibling =
    idx >= 0 && idx < siblings.length - 1 ? siblings[idx + 1] : null;
  const { id: seriesId, label } = seriesForStory(detail);
  const works = idx >= 0 && (!nextSibling || idx === 0) ? getStorySeries(list) : [];
  const related = getRelatedWorks(works, seriesId);
  const chaosRelated = getRelatedWorks(works, seriesId, true);
  const nextWork = nextSibling ? undefined : related.find((work) => work.next);
  const previousWorkEnd = idx === 0 ? related.find((work) => !work.next)?.adjacentEpisodeId : undefined;
  const nextId = nextSibling?.id ?? nextWork?.adjacentEpisodeId;
  const nextDetail = nextId
    ? await fetchStoryDetail(nextId).catch(() => null)
    : null;
  const nextPreloadImages =
    nextDetail?.images
      .slice(0, 1)
      .map((i) => i.imageUrl)
      .filter(isSafeImageUrl) ?? [];

  return (<>
    <JsonLd data={{ "@context": "https://schema.org", "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "테런 스토리", item: siteUrl() },
        { "@type": "ListItem", position: 2, name: label, item: siteUrl(seriesPath(seriesId)) },
        { "@type": "ListItem", position: 3, name: detail.subject, item: siteUrl(`/stories/${detail.id}/`) },
      ] }} />
    <StoryViewer
      key={detail.id}
      story={detail}
      siblings={siblings}
      yearLabel={yearLabel}
      nextPreloadImages={nextPreloadImages}
      previousWorkEnd={previousWorkEnd}
      chaosRelated={chaosRelated}
      nextWork={nextWork}
    />
  </>
  );
}
