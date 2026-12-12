"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { db } from "@/lib/db";

export function useStoryViewerStatus({
  storyId,
  favoriteId,
  showToast,
}: {
  storyId: number;
  favoriteId: number;
  showToast: (message: string) => void;
}) {
  const [isRead, setIsRead] = useState(false);
  const [isFavorite, setIsFavorite] = useState(false);
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [readIds, setReadIds] = useState<Set<number>>(new Set());
  const favPendingRef = useRef(false);
  const bookmarkPendingRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    db.stories.readEntries().then(({ entries, hasPending }) => {
      if (cancelled) return;
      if (hasPending) showToast("일부 읽기 기록이 임시 저장 중이에요. 저장 공간을 확인해 주세요");
      setReadIds(new Set(entries.filter((e) => e.readAt > 0).map((e) => e.id)));
      const cur = entries.find((e) => e.id === storyId);
      setIsRead(!!(cur && cur.readAt > 0));
      setIsFavorite(entries.some((e) => e.id === favoriteId && (e.seriesFavoritedAt ?? 0) > 0));
      setIsBookmarked(!!(cur && (cur.bookmarkedAt ?? 0) > 0));
    }).catch(() => {
      if (!cancelled) showToast("기록을 불러올 수 없어요. 브라우저의 저장소 설정을 확인해 주세요");
    });
    return () => {
      cancelled = true;
    };
  }, [storyId, favoriteId, showToast]);

  const onReadSaved = useCallback(() => {
    setIsRead(true);
    setReadIds((p) => p.has(storyId) ? p : new Set(p).add(storyId));
  }, [storyId]);

  const handleMarkRead = useCallback(async () => {
    if (isRead) return;
    const result = await db.stories.updateProgress(storyId, 1, undefined, true);
    if (result === null) { showToast("이 기기에 시청 기록을 저장하지 못했어요"); return; }
    onReadSaved();
  }, [storyId, isRead, showToast, onReadSaved]);

  const toggleFavorite = useCallback(async () => {
    if (favPendingRef.current) return;
    favPendingRef.current = true;
    try {
      const next = await db.stories.toggleSeriesFavoriteAtomic(favoriteId);
      if (next === null) { showToast("작품 찜을 저장하지 못했어요"); return; }
      setIsFavorite(next);
      showToast(next ? "내 서재에 작품을 찜했어요" : "작품 찜 해제");
    } finally {
      favPendingRef.current = false;
    }
  }, [favoriteId, showToast]);

  const toggleBookmark = useCallback(async () => {
    if (bookmarkPendingRef.current) return;
    bookmarkPendingRef.current = true;
    try {
      const next = await db.stories.toggleBookmarkAtomic(storyId);
      if (next === null) { showToast("책갈피를 저장하지 못했어요"); return; }
      setIsBookmarked(next);
      showToast(next ? "책갈피 추가" : "책갈피 해제");
    } finally {
      bookmarkPendingRef.current = false;
    }
  }, [storyId, showToast]);

  return {
    isRead,
    isFavorite,
    isBookmarked,
    readIds,
    handleMarkRead,
    onReadSaved,
    toggleFavorite,
    toggleBookmark,
  };
}
