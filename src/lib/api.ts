import stories from "../data/stories.json";
import type { StoryDetail, StoryListItem } from "./types";

export function fetchStoryList(): Promise<StoryListItem[]> {
  return Promise.resolve(
    stories.map<StoryListItem>((s) => ({
      id: s.id,
      subject: s.subject,
      category: s.category,
      openDt: s.openDt,
      openYear: s.openYear,
      hashTagSubject: s.hashTagSubject,
      thumbnail: s.thumbnail,
      hasImages: s.images.length > 0,
    }))
  );
}

export function fetchStoryDetail(id: number): Promise<StoryDetail | null> {
  const hit = stories.find((s) => s.id === id);
  return Promise.resolve(hit ? { ...hit, hasImages: hit.images.length > 0 } : null);
}

export function listAllIds(): number[] {
  return stories.map((s) => s.id);
}
