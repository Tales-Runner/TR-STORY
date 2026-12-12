"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { db, type StoryEntry } from "./db";
import { PROGRESS } from "./progress";

export interface ReadStatus {
  readIds: Set<number>;
  favoriteIds: Set<number>;
  bookmarkIds: Set<number>;
  progress: Map<number, number>;
  lastReadAt: Map<number, number>;
  /** Raw entries — needed by My Page for timeline / sorting by timestamp. */
  entries: StoryEntry[];
  ready: boolean;
  storageError: string | null;
  toggleRead: (id: number) => Promise<void>;
  toggleFavorite: (id: number) => Promise<void>;
  toggleBookmark: (id: number) => Promise<void>;
  refresh: () => Promise<void>;
}

export function useReadStatus(): ReadStatus {
  const [entries, setEntries] = useState<StoryEntry[]>([]);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const readPendingRef = useRef<Set<number>>(new Set());
  const favPendingRef = useRef<Set<number>>(new Set());
  const bookmarkPendingRef = useRef<Set<number>>(new Set());

  const refresh = useCallback(async () => {
    try {
      const { entries, hasPending } = await db.stories.readEntries();
      setEntries(entries);
      setStorageError(hasPending ? "일부 읽기 기록은 임시 저장 중이에요. 브라우저의 저장 공간을 확인해 주세요." : null);
    } catch {
      setStorageError("기록을 불러올 수 없어요. 브라우저의 사이트 저장소 설정을 확인해 주세요.");
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
  }, [refresh]);

  const toggleRead = useCallback(
    async (id: number) => {
      if (readPendingRef.current.has(id)) return;
      readPendingRef.current.add(id);
      try {
        if (await db.stories.toggleReadAtomic(id) === null) {
          setStorageError("읽음 기록을 저장하지 못했어요. 브라우저의 저장 공간을 확인해 주세요.");
          return;
        }
        await refresh();
      } finally {
        readPendingRef.current.delete(id);
      }
    },
    [refresh]
  );

  const toggleFavorite = useCallback(
    async (id: number) => {
      if (favPendingRef.current.has(id)) return;
      favPendingRef.current.add(id);
      try {
        if (await db.stories.toggleSeriesFavoriteAtomic(id) === null) {
          setStorageError("작품 찜을 저장하지 못했어요. 브라우저의 저장 공간을 확인해 주세요.");
          return;
        }
        await refresh();
      } finally {
        favPendingRef.current.delete(id);
      }
    },
    [refresh]
  );

  const toggleBookmark = useCallback(
    async (id: number) => {
      if (bookmarkPendingRef.current.has(id)) return;
      bookmarkPendingRef.current.add(id);
      try {
        if (await db.stories.toggleBookmarkAtomic(id) === null) {
          setStorageError("책갈피를 저장하지 못했어요. 브라우저의 저장 공간을 확인해 주세요.");
          return;
        }
        await refresh();
      } finally {
        bookmarkPendingRef.current.delete(id);
      }
    },
    [refresh]
  );

  const { readIds, favoriteIds, bookmarkIds, progress, lastReadAt } = useMemo(() => {
    const reads = new Set<number>();
    const favs = new Set<number>();
    const bookmarks = new Set<number>();
    const prog = new Map<number, number>();
    const recent = new Map<number, number>();
    for (const e of entries) {
      recent.set(e.id, Math.max(e.lastReadAt ?? 0, e.readAt));
      if (e.readAt > 0) reads.add(e.id);
      if ((e.seriesFavoritedAt ?? 0) > 0) favs.add(e.id);
      if ((e.bookmarkedAt ?? 0) > 0) bookmarks.add(e.id);
      if (
        typeof e.scrollProgress === "number" &&
        e.scrollProgress > PROGRESS.NOISE_FLOOR
      ) {
        prog.set(e.id, e.scrollProgress);
      }
    }
    return {
      readIds: reads,
      favoriteIds: favs,
      bookmarkIds: bookmarks,
      progress: prog,
      lastReadAt: recent,
    };
  }, [entries]);

  return {
    readIds,
    favoriteIds,
    bookmarkIds,
    progress,
    lastReadAt,
    entries,
    ready,
    storageError,
    toggleRead,
    toggleFavorite,
    toggleBookmark,
    refresh,
  };
}
