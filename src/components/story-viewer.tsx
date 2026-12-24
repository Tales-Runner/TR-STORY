"use client";

import { useReadingEntry } from "@/lib/use-reading-entry";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useChaosRoute } from "@/lib/use-chaos-route";
import { readingPath, localListPath, readListReturn } from "@/lib/list-navigation";
import { seriesForStory } from "@/lib/series";
import type { getRelatedWorks } from "@/lib/discovery";
import { seriesPath } from "@/lib/series-pages";
import type { StoryDetail, StoryListItem } from "@/lib/types";
import { useBodyScrollLock } from "@/lib/use-body-scroll-lock";
import { useDocumentKeydown } from "@/lib/use-document-keydown";
import { useFocusTrap } from "@/lib/use-focus-trap";
import { useSwipeNav } from "@/lib/use-swipe-nav";
import { ViewerMedia } from "./viewer-media";
import { ViewerEnding } from "./viewer-ending";
import { EpisodeDrawer } from "./episode-drawer";
import { KeyboardHelp } from "./keyboard-help";
import { useScrollRestore } from "./use-scroll-restore";
import { useResumePrompt } from "./use-resume-prompt";
import { useStoryViewerStatus } from "./use-story-viewer-status";
import { useViewerToast } from "./use-viewer-toast";
import {
  ResumeBanner,
  TapHint,
  ViewerBottomBar,
  ViewerHelpButton,
  ViewerToast,
  ViewerTopBar,
} from "./story-viewer-parts";

export function StoryViewer({
  story,
  siblings,
  yearLabel,
  nextPreloadImages,
  previousWorkEnd,
  nextWork: seasonNext,
  chaosRelated,
}: {
  story: StoryDetail;
  siblings: StoryListItem[];
  yearLabel: string;
  nextPreloadImages?: string[];
  previousWorkEnd?: number;
  chaosRelated: ReturnType<typeof getRelatedWorks>;
  nextWork?: ReturnType<typeof getRelatedWorks>[number];
}) {
  const router = useRouter();
  const idx = siblings.findIndex((s) => s.id === story.id);
  const entryRef = useReadingEntry<HTMLDivElement>("reader", String(story.id), idx);
  const { id: seriesId, label } = seriesForStory(story);
  const chaos = useChaosRoute(seriesId);
  const previous = chaos ? chaosRelated.find(work => !work.next)?.adjacentEpisodeId : previousWorkEnd;
  const prevId = idx > 0 ? siblings[idx - 1].id : previous;
  const next = idx >= 0 && idx < siblings.length - 1 ? siblings[idx + 1] : null;
  const nextWork = chaos ? (!next ? chaosRelated.find(work => work.next) : undefined) : seasonNext;
  const nextId = next?.id ?? nextWork?.adjacentEpisodeId;
  const hasPrev = prevId !== undefined;
  const hasNext = nextId !== undefined;

  const [barVisible, setBarVisible] = useState(true);
  const [showDrawer, setShowDrawer] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  // 첫 진입 시 nav 가 자동 숨김되는 순간, 화면 어디나 탭하면 다시 떠오른다는
  // 힌트를 짧게 표시. localStorage 로 한 번만 노출.
  const [tapHint, setTapHint] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const autoHideTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const tapHintTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const { viewerToast, showToast } = useViewerToast();
  const onSaveError = useCallback(() => showToast("이 기기에 읽기 기록을 저장하지 못했어요. 저장 공간을 확인해 주세요"), [showToast]);
  const {
    isRead,
    isFavorite,
    isBookmarked,
    readIds,
    handleMarkRead,
    onReadSaved,
    toggleFavorite,
    toggleBookmark,
  } = useStoryViewerStatus({
    storyId: story.id,
    favoriteId: seriesForStory(story).representativeId ?? Math.min(story.id, ...siblings.map((s) => s.id)),
    showToast,
  });

  useBodyScrollLock(true);
  // Disable the outer focus trap while a nested dialog is open — otherwise
  // both traps register keydown listeners and the outer one cycles Tab
  // through the inner dialog's buttons too.
  useFocusTrap(!showDrawer && !showHelp, rootRef, closeBtnRef);

  useEffect(() => {
    const revealForKeyboard = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || barVisible || showDrawer || showHelp) return;
      // Run before the focus trap and browser default, which would otherwise
      // jump to the footer while the toolbar controls are inert.
      event.preventDefault();
      event.stopPropagation();
      setBarVisible(true);
      requestAnimationFrame(() => closeBtnRef.current?.focus({ preventScroll: true }));
    };
    document.addEventListener("keydown", revealForKeyboard, true);
    return () => document.removeEventListener("keydown", revealForKeyboard, true);
  }, [barVisible, showDrawer, showHelp]);

  // Reset auto-hide timer on every story change so each navigation gets a
  // fresh hide cycle (was previously empty-deps → only fired once on mount).
  // setState is the intended sync to the new "story" external input.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setBarVisible(true);
    autoHideTimerRef.current = setTimeout(() => {
      if (document.activeElement?.closest("[data-viewer-toolbar]") && document.activeElement.matches(":focus-visible")) return;
      setBarVisible(false);
      // 처음 자동 숨김되는 순간, 한 번만 "탭하면 메뉴" 힌트 노출. 안쪽 타이머도
      // ref 에 기록해서 unmount cleanup 에서 같이 정리(leak 방지).
      try {
        if (localStorage.getItem("tr-story-viewer-tap-hint") !== "1") {
          setTapHint(true);
          localStorage.setItem("tr-story-viewer-tap-hint", "1");
          tapHintTimerRef.current = setTimeout(() => setTapHint(false), 2200);
        }
      } catch {}
    }, 2500);
    return () => clearTimeout(autoHideTimerRef.current);
  }, [story.id]);

  // Defensive cleanup: clear ALL viewer-owned timers on unmount so they
  // don't fire setState on an unmounted component after `goClose`.
  useEffect(() => {
    return () => {
      clearTimeout(scrollTimerRef.current);
      clearTimeout(autoHideTimerRef.current);
      clearTimeout(tapHintTimerRef.current);
    };
  }, []);

  const {
    resumePercent,
    setResumePercent,
    dismissResume,
    setResumeHoldOpen,
  } = useResumePrompt({ storyId: story.id });

  const { scrollProgress, handleScroll: restoreHandleScroll, restoreThrough, resetPosition, pendingPanel } =
    useScrollRestore({
      storyId: story.id,
      scrollRef,
      onReadSaved,
      onResumeFromPercent: setResumePercent,
      onSaveError,
    });

  const goPrev = useCallback(() => {
    if (prevId !== undefined) router.push(readingPath(`/stories/${prevId}/`, chaos));
  }, [prevId, router, chaos]);
  const goNext = useCallback(() => {
    if (nextId !== undefined) router.push(readingPath(`/stories/${nextId}/`, chaos));
  }, [nextId, router, chaos]);
  const goClose = useCallback(() => {
    const saved = readListReturn();
    const path = saved ? localListPath(saved.href, process.env.NEXT_PUBLIC_BASE_PATH ?? "") : null;
    router.push(path ?? readingPath(seriesPath(seriesId), chaos));
  }, [router, seriesId, chaos]);
  const goJump = useCallback(
    (id: number) => {
      router.push(readingPath(`/stories/${id}/`, chaos));
    },
    [router, chaos]
  );

  useDocumentKeydown(
    useCallback(
      (e: KeyboardEvent) => {
        if (e.defaultPrevented || e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
        // Don't capture keys while user is typing in a form control.
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        if (e.key === "Escape") {
          if (showHelp) setShowHelp(false);
          else if (showDrawer) setShowDrawer(false);
          else goClose();
        } else if (!showDrawer && (e.key === "?" || (e.shiftKey && e.key === "/"))) {
          setShowHelp((v) => !v);
        } else if (
          (e.key === "ArrowLeft" || e.key === "j") &&
          hasPrev &&
          !showHelp &&
          !showDrawer
        ) {
          goPrev();
        } else if (
          (e.key === "ArrowRight" || e.key === "k") &&
          hasNext &&
          !showHelp &&
          !showDrawer
        ) {
          goNext();
        }
      },
      [goClose, goPrev, goNext, hasPrev, hasNext, showHelp, showDrawer]
    )
  );

  const nearEnd = scrollProgress >= 0.75;
  // Avoid competing with the current episode or using constrained mobile data.
  useEffect(() => {
    if (!nearEnd || !nextPreloadImages?.length || (chaos && !next)) return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (connection?.saveData || ["slow-2g", "2g"].includes(connection?.effectiveType ?? "")) return;
    for (const url of nextPreloadImages) {
      if (!url) continue;
      const preload = new Image();
      // 렌더 시점의 <img> 와 동일하게 no-referrer 로 프리페치해야 캐시가
      // 재사용되고, 원본 CDN 의 Referer 차단에도 동일하게 견딘다.
      preload.referrerPolicy = "no-referrer";
      preload.src = url;
    }
  }, [nearEnd, nextPreloadImages, chaos, next]);

  const handleScroll = useCallback(() => {
    restoreHandleScroll();
    if (!document.activeElement?.closest("[data-viewer-toolbar]") || !document.activeElement.matches(":focus-visible")) setBarVisible(false);
    clearTimeout(scrollTimerRef.current);
    clearTimeout(autoHideTimerRef.current);
    scrollTimerRef.current = setTimeout(() => setBarVisible(true), 1800);
  }, [restoreHandleScroll]);

  const toggleBar = useCallback(() => {
    clearTimeout(scrollTimerRef.current);
    clearTimeout(autoHideTimerRef.current);
    setBarVisible((v) => !v);
  }, []);

  const { onTouchStart, onTouchEnd } = useSwipeNav({
    onPrev: goPrev,
    onNext: goNext,
    hasPrev,
    hasNext,
  });

  const barClass = barVisible
    ? "opacity-100 translate-y-0"
    : "opacity-0 pointer-events-none translate-y-1";
  const barClassTop = barVisible
    ? "opacity-100 translate-y-0"
    : "opacity-0 pointer-events-none -translate-y-1";

  const titleId = `story-viewer-title-${story.id}`;


  return (
    <div
      ref={rootRef}
      role="dialog"
      onKeyDownCapture={(event) => {
        if (event.key === "Tab") {
          clearTimeout(autoHideTimerRef.current);
          clearTimeout(scrollTimerRef.current);
          setBarVisible(true);
        }
      }}
      onFocusCapture={(event) => {
        if (event.target.closest("[data-viewer-toolbar]") && event.target.matches(":focus-visible")) {
          clearTimeout(autoHideTimerRef.current);
          clearTimeout(scrollTimerRef.current);
          setBarVisible(true);
        }
      }}
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[70] flex flex-col bg-black"
    >
      {/* Outer dark gutter; inner shell grows on larger viewports */}
      <div className="absolute inset-0 mx-auto max-w-[480px] md:max-w-[560px] lg:max-w-[720px] flex flex-col bg-[#0a0612] shadow-2xl">
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto overflow-x-hidden overscroll-contain no-scrollbar"
          onScroll={handleScroll}
          onClick={toggleBar}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          <ViewerTopBar
            visible={barVisible}
            titleId={titleId}
            story={story}
            barClassTop={barClassTop}
            closeBtnRef={closeBtnRef}
            onClose={goClose}
            isFavorite={isFavorite}
            onToggleFavorite={toggleFavorite}
            isBookmarked={isBookmarked}
            onToggleBookmark={toggleBookmark}
          />
          <div ref={entryRef}>
            <ViewerMedia isRead={isRead} onMarkRead={handleMarkRead} story={story} restoreThrough={restoreThrough} />
            <ViewerEnding
              storyId={story.id}
              next={next}
              nextWork={nextWork}
              isRead={isRead}
              pendingPanel={pendingPanel}
              chaos={chaos}
              seriesHref={readingPath(seriesPath(seriesId), chaos)}
              seriesName={label}
            />
          </div>
        </div>

        <ViewerBottomBar
          visible={barVisible}
          barClass={barClass}
          scrollProgress={scrollProgress}
          siblings={siblings}
          yearLabel={yearLabel}
          index={idx}
          hasPrev={hasPrev}
          hasNext={hasNext}
          onOpenDrawer={() => setShowDrawer(true)}
          onPrev={goPrev}
          onNext={goNext}
        />

        {viewerToast && <ViewerToast message={viewerToast} />}

        {tapHint && <TapHint />}

        {resumePercent !== null && (
          <ResumeBanner
            resumePercent={resumePercent}
            onReset={() => { resetPosition(); dismissResume(); }}
            onDismiss={dismissResume}
            onHoldChange={setResumeHoldOpen}
          />
        )}

        {showDrawer && (
          <EpisodeDrawer
            yearLabel={yearLabel}
            episodes={siblings}
            currentId={story.id}
            readIds={readIds}
            onSelect={goJump}
            onClose={() => setShowDrawer(false)}
          />
        )}

        {showHelp && <KeyboardHelp onClose={() => setShowHelp(false)} />}
      </div>

      {/* Desktop-only help button in the right gutter. prev/next 는 하단
          nav 에 이미 있으니 거터엔 두지 않는다 (이전에 중복 노출이었음). */}
      <ViewerHelpButton onOpen={() => setShowHelp(true)} />

    </div>
  );
}
