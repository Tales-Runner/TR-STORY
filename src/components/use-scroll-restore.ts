"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { db, type ReadingPosition } from "@/lib/db";
import { PROGRESS } from "@/lib/progress";
import { measureReadingProgress, restoreReadingPosition } from "@/lib/reading-position";
import type { PanelLoadPlan } from "@/lib/viewer-images";

const firstPanels: PanelLoadPlan = { first: 0, last: 1 };

interface Options {
  storyId: number;
  scrollRef: React.RefObject<HTMLElement | null>;
  onReadSaved?: () => void;
  onResumeFromPercent?: (percent: number) => void;
  onSaveError?: () => void;
}

export function useScrollRestore({ storyId, scrollRef, onReadSaved, onResumeFromPercent, onSaveError }: Options) {
  const [scrollProgress, setScrollProgress] = useState(0);
  const [panelPlan, setPanelPlan] = useState<PanelLoadPlan | null>(null);
  const [pendingPanel, setPendingPanel] = useState<number | "loading" | null>(null);
  const readFrom = useRef(0);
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
    const value = measureReadingProgress(el, readFrom.current);
    if (!value) return;
    // 이어 읽은 곳보다 위로 되돌아갔다면 그 구간도 이후 완독 판정에 포함한다.
    const first = Math.min(readFrom.current, value.position.panel);
    readFrom.current = first;
    if (value.pendingThrough >= 0) {
      const last = value.pendingThrough;
      setPanelPlan((plan) => plan && plan.first === first && plan.last >= last
        ? plan : { ...plan, first, last });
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
    observer.observe(el, { subtree: true, attributes: true, attributeFilter: ["data-loaded", "data-ready", "data-requested"] });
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
    let stopAligning = () => {};
    restoring.current = true;
    readFrom.current = 0;
    snapshot.current = null;
    reachedEnd.current = false;
    saveFailed.current = false;
    // Reset the state belonging to the previous episode.
    setScrollProgress(0);
    setPanelPlan(null);
    setPendingPanel(null);
    // 브라우저 저장소가 응답하지 않아도 첫 화면은 열리도록 한다.
    const fallback = setTimeout(() => setPanelPlan(firstPanels), 500);
    const finish = () => {
      restoring.current = false;
      clearTimeout(fallback);
      stopAligning();
      el.removeEventListener("wheel", interrupt);
      el.removeEventListener("touchstart", interrupt);
      el.removeEventListener("pointerdown", interrupt);
      el.removeEventListener("keydown", interrupt);
    };
    cancelRestoreRef.current = finish;
    const interrupt = () => {
      finish();
      setPanelPlan((plan) => plan ?? firstPanels);
      measure(true);
    };
    el.addEventListener("wheel", interrupt, { passive: true });
    el.addEventListener("touchstart", interrupt, { passive: true });
    el.addEventListener("pointerdown", interrupt);
    el.addEventListener("keydown", interrupt);

    void db.stories.get(storyId).then((entry) => {
      if (cancelled || !restoring.current) return;
      clearTimeout(fallback);
      const progress = Number.isFinite(entry?.scrollProgress) ? entry!.scrollProgress! : 0;
      const hasPanels = !!el.querySelector("[data-panel]");
      const search = new URLSearchParams(window.location.search);
      const startOver = search.get("start") === "1";
      if (startOver) {
        search.delete("start");
        window.history.replaceState(null, "", window.location.pathname + (search.size ? "?" + search.toString() : ""));
        snapshot.current = { progress: 0, position: hasPanels ? { panel: 0, offset: 0 } : undefined };
        save();
      }
      if (!hasPanels || startOver || progress <= PROGRESS.RESUME_MIN || progress >= PROGRESS.RESUME_MAX) {
        el.scrollTop = 0;
        setPanelPlan(firstPanels);
        finish();
        if (!startOver) measure(true);
        return;
      }
      setScrollProgress(progress);
      onResumeFromPercent?.(Math.round(progress * 100));
      stopAligning = restoreReadingPosition(el, progress, entry?.position, (plan, settled) => {
        readFrom.current = plan.first;
        setPanelPlan(plan);
        if (settled) {
          finish();
          measure(true);
        }
      });
    });
    return () => {
      cancelled = true;
      finish();
    };
  }, [storyId, scrollRef, onResumeFromPercent, save, measure]);

  const resetPosition = useCallback(() => {
    cancelRestoreRef.current();
    scrollRef.current?.scrollTo({ top: 0, behavior: "instant" });
    setScrollProgress(0);
    setPanelPlan(firstPanels);
    setPendingPanel(null);
    readFrom.current = 0;
    reachedEnd.current = false;
    snapshot.current = { progress: 0, position: { panel: 0, offset: 0 } };
    save();
  }, [scrollRef, save]);

  return { scrollProgress, handleScroll, panelPlan, resetPosition, pendingPanel };
}
