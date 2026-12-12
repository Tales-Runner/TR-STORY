"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { db, type ReadingPosition } from "@/lib/db";
import { PROGRESS } from "@/lib/progress";
import { measureReadingProgress, positionScrollTop, validPosition } from "@/lib/reading-position";

interface Options {
  storyId: number;
  scrollRef: React.RefObject<HTMLElement | null>;
  onReadSaved?: () => void;
  onResumeFromPercent?: (percent: number) => void;
  onSaveError?: () => void;
}

export function useScrollRestore({ storyId, scrollRef, onReadSaved, onResumeFromPercent, onSaveError }: Options) {
  const [scrollProgress, setScrollProgress] = useState(0);
  const [restoreThrough, setRestoreThrough] = useState(-1);
  const [pendingPanel, setPendingPanel] = useState<number | "loading" | null>(null);
  const restoring = useRef(true);
  const reachedEnd = useRef(false);
  const snapshot = useRef<{ progress: number; position?: ReadingPosition; completed?: boolean } | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const saveFailed = useRef(false);
  const cancelRestoreRef = useRef<() => void>(() => {});

  const save = useCallback(() => {
    clearTimeout(saveTimer.current);
    saveTimer.current = undefined;
    const value = snapshot.current;
    if (!value) return;
    snapshot.current = null;
    void db.stories.updateProgress(storyId, value.progress, value.position, value.completed).then((result) => {
      if (result === null) {
        if (value.completed) reachedEnd.current = false;
        if (!saveFailed.current || value.completed) onSaveError?.();
        saveFailed.current = true;
        return;
      }
      saveFailed.current = false;
      if (value.completed) onReadSaved?.();
    });
  }, [storyId, onSaveError, onReadSaved]);

  const measure = useCallback((endOnly: boolean) => {
    const el = scrollRef.current;
    if (!el || restoring.current) return;
    const value = measureReadingProgress(el);
    if (!value) return;
    // 빠르게 끝까지 넘기면 관찰 범위를 지나친 중간 이미지도 불러온다.
    // 완독은 모든 이미지가 실제로 로드되고 끝이 보일 때만 기록한다.
    if (value.pendingThrough >= 0) {
      setRestoreThrough(value.pendingThrough);
      setPendingPanel(value.failedPanel >= 0 ? value.failedPanel : "loading");
    } else {
      setPendingPanel(null);
    }
    if ((endOnly && !value.completed) || (value.completed && reachedEnd.current)) return;
    reachedEnd.current = value.completed;
    snapshot.current = value;
    setScrollProgress(value.progress);
    if (value.completed) save();
    else if (!saveTimer.current) saveTimer.current = setTimeout(save, 750);
  }, [scrollRef, save]);

  const handleScroll = useCallback(() => measure(false), [measure]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    // React가 캐시·지연 로드·재시도 결과를 DOM에 반영한 뒤 실제 높이로 재판정한다.
    const observer = new MutationObserver(() => measure(true));
    observer.observe(el, { subtree: true, attributes: true, attributeFilter: ["data-loaded", "data-ready"] });
    const resize = new ResizeObserver(() => measure(true));
    resize.observe(el);
    const lastPanel = Array.from(el.querySelectorAll<HTMLElement>("[data-panel]")).at(-1);
    if (lastPanel) resize.observe(lastPanel);
    const flush = () => { measure(true); save(); };
    const hide = () => { if (document.visibilityState === "hidden") flush(); };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", flush);
    return () => {
      observer.disconnect();
      resize.disconnect();
      save();
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", flush);
    };
  }, [measure, save, scrollRef]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let cancelled = false;
    let observer: ResizeObserver | undefined;
    let frame = 0;
    let schedule = () => {};
    restoring.current = true;
    snapshot.current = null;
    reachedEnd.current = false;
    saveFailed.current = false;
    // Reset the state belonging to the previous episode.
    setScrollProgress(0);
    setRestoreThrough(-1);
    setPendingPanel(null);
    const finish = () => {
      restoring.current = false;
      observer?.disconnect();
      cancelAnimationFrame(frame);
      el.removeEventListener("load", schedule, true);
      el.removeEventListener("error", schedule, true);
    };
    cancelRestoreRef.current = finish;
    const interrupt = () => finish();
    el.addEventListener("wheel", interrupt, { passive: true });
    el.addEventListener("touchstart", interrupt, { passive: true });
    el.addEventListener("pointerdown", interrupt);
    el.addEventListener("keydown", interrupt);

    void db.stories.get(storyId).then((entry) => {
      if (cancelled || !restoring.current) return;
      const progress = Number.isFinite(entry?.scrollProgress) ? entry!.scrollProgress! : 0;
      const panels = Array.from(el.querySelectorAll<HTMLElement>("[data-panel]"));
      const position = validPosition(entry?.position, panels.length) ? entry.position : undefined;
      const search = new URLSearchParams(window.location.search);
      const startOver = search.get("start") === "1";
      if (startOver) {
        search.delete("start");
        window.history.replaceState(null, "", window.location.pathname + (search.size ? "?" + search.toString() : ""));
        snapshot.current = { progress: 0, position: panels.length ? { panel: 0, offset: 0 } : undefined };
        save();
      }
      if (!panels.length || startOver || progress <= PROGRESS.RESUME_MIN || progress >= PROGRESS.RESUME_MAX) {
        el.scrollTop = 0;
        finish();
        if (!startOver) measure(true);
        return;
      }
      // Legacy percentage records need their full geometry loaded once.
      setRestoreThrough(position?.panel ?? panels.length - 1);
      setScrollProgress(progress);
      onResumeFromPercent?.(Math.round(progress * 100));
      const align = () => {
        if (cancelled || !restoring.current) return;
        const target = position ? positionScrollTop(el, position) : null;
        el.scrollTop = target ?? progress * (el.scrollHeight - el.clientHeight);
        const required = panels.slice(0, (position?.panel ?? panels.length - 1) + 1);
        if (required.every((panel) => panel.dataset.ready === "true")) {
          finish();
          measure(true);
        }
      };
      schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(align); };
      observer = new ResizeObserver(schedule);
      panels.forEach((panel) => observer?.observe(panel));
      el.addEventListener("load", schedule, true);
      el.addEventListener("error", schedule, true);
      schedule();
    });
    return () => {
      cancelled = true;
      finish();
      el.removeEventListener("wheel", interrupt);
      el.removeEventListener("touchstart", interrupt);
      el.removeEventListener("pointerdown", interrupt);
      el.removeEventListener("keydown", interrupt);
    };
  }, [storyId, scrollRef, onResumeFromPercent, save, measure]);

  const resetPosition = useCallback(() => {
    cancelRestoreRef.current();
    scrollRef.current?.scrollTo({ top: 0, behavior: "instant" });
    setScrollProgress(0);
    reachedEnd.current = false;
    snapshot.current = { progress: 0, position: { panel: 0, offset: 0 } };
    save();
  }, [scrollRef, save]);

  return { scrollProgress, handleScroll, restoreThrough, resetPosition, pendingPanel };
}
