import { describe, expect, it } from "vitest";
import stories from "../data/stories.json";
import { fetchStoryDetail, fetchStoryList } from "./api";
import { absoluteSiteUrl, normalizeSiteUrl } from "./site-url";
import { getSeriesPages, seriesPath } from "./series-pages";
import { episodeTitleInSeries } from "./series";
import { localListPath } from "./list-navigation";

describe("searchable routes across deployment hosts", () => {
  it("목록과 상세는 웹툰과 영상의 열람 가능 여부가 같고 목록에는 패널을 싣지 않는다", async () => {
    const list = await fetchStoryList();
    expect(list).toHaveLength(stories.length);
    for (const entry of list) {
      expect(entry).not.toHaveProperty("images");
      const detail = await fetchStoryDetail(entry.id);
      expect(detail?.hasImages).toBe(entry.hasImages);
      expect(detail?.images.length).toBeGreaterThan(0);
    }
    expect(await fetchStoryDetail(-1)).toBeNull();
  });

  it("preserves the Pages prefix and supports a root-domain deployment", () => {
    expect(absoluteSiteUrl("https://tales-runner.github.io/TR-STORY/", "/stories/260/"))
      .toBe("https://tales-runner.github.io/TR-STORY/stories/260/");
    expect(absoluteSiteUrl("https://example.vercel.app/", "/stories/260/"))
      .toBe("https://example.vercel.app/stories/260/");
    for (const url of ["javascript:alert(1)", "https://example.com/?bad=1", "https://user:pass@example.com/"]) {
      expect(() => normalizeSiteUrl(url)).toThrow();
    }
  });

  it("gives every episode one discoverable series with a unique path", () => {
    const pages = getSeriesPages(stories.map((story) => ({ ...story, hasImages: story.images.length > 0 })));
    expect(new Set(pages.map(({ id }) => seriesPath(id))).size).toBe(pages.length);
    expect(pages.flatMap(({ episodes }) => episodes)).toHaveLength(stories.length);
    for (const page of pages) {
      expect(decodeURIComponent(seriesPath(page.id))).toBe(`/series/${page.id}/`);
      const dates = page.episodes.map((episode) => episode.openDt);
      expect(dates).toEqual([...dates].sort());
    }
  });

  it("shortens only the matching series name and keeps each episode's own title", () => {
    expect(episodeTitleInSeries("테일즈 아틀리에 - 0화", "테일즈 아틀리에")).toBe("0화");
    expect(episodeTitleInSeries("테일즈 아틀리에 - 完 -", "테일즈 아틀리에")).toBe("完");
    expect(episodeTitleInSeries("바우나비 아일랜드 4화", "바우나비 아일랜드")).toBe("4화");
    expect(episodeTitleInSeries("카오스 : 대반격 - 1화 이든의 과거", "카오스 대반격")).toBe("1화 이든의 과거");
    expect(episodeTitleInSeries("히든러프 - 미야의 소원", "캐릭터 스토리")).toBe("히든러프 - 미야의 소원");
    expect(episodeTitleInSeries("라라의 첫번째 OST - 바람이 되어", "라라")).toBe("라라의 첫번째 OST - 바람이 되어");
  });

  it("returns to a series without accepting external or malformed destinations", () => {
    const path = seriesPath("테일즈-아틀리에");
    expect(localListPath(`/TR-STORY${path}`, "/TR-STORY")).toBe(path);
    expect(localListPath(path, "")).toBe(path);
    for (const invalid of ["/other/series/a/", "/TR-STORY/series/a/b/", "/TR-STORY/series/../../admin/", "//evil.test/series/a/"]) {
      expect(localListPath(invalid, "/TR-STORY")).toBeNull();
    }
  });
});
