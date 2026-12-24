"use client";

import type { RefObject } from "react";
import type { StoryDetail, StoryListItem } from "@/lib/types";
import { formatDate } from "@/lib/format";

export function ViewerTopBar({
  visible,
  titleId,
  story,
  barClassTop,
  closeBtnRef,
  onClose,
  isFavorite,
  onToggleFavorite,
  isBookmarked,
  onToggleBookmark,
}: {
  visible: boolean;
  titleId: string;
  story: StoryDetail;
  barClassTop: string;
  closeBtnRef: RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  isBookmarked: boolean;
  onToggleBookmark: () => void;
}) {
  return (
    <header
      data-viewer-toolbar
      inert={!visible}
      onClick={(event) => event.stopPropagation()}
      className={`sticky top-0 z-10 flex items-center justify-between border-b border-white/10 bg-[#13101f]/95 px-3 py-2 backdrop-blur-md transition duration-200 ${barClassTop}`}
      style={{ paddingTop: "calc(0.5rem + env(safe-area-inset-top, 0px))" }}
    >
      <button
        ref={closeBtnRef}
        onClick={onClose}
        aria-label="목록으로"
        className="shrink-0 rounded-lg p-2 text-white/70 hover:bg-white/10 min-h-[44px] min-w-[44px] flex items-center justify-center"
      >
        <span className="text-sm">목록</span>
      </button>
      <div className="min-w-0 flex-1 px-2">
        <h1
          id={titleId}
          className="break-words text-center text-sm font-semibold leading-snug text-white"
        >
          {story.subject}
        </h1>
        <p className="mt-0.5 text-center text-xs text-white/70">
          {formatDate(story.openDt)}
        </p>
      </div>
      <div className="shrink-0 flex items-center gap-1">
        <button
          onClick={onToggleFavorite}
          aria-label={isFavorite ? "작품 찜 해제" : "작품 찜"}
          aria-pressed={isFavorite}
          title={isFavorite ? "작품 찜 해제" : "작품 찜"}
          className={`rounded-lg p-2 min-h-[44px] min-w-[44px] flex items-center justify-center transition-colors ${
            isFavorite
              ? "text-[#c8d1ff] bg-white/10"
              : "text-white/80 hover:bg-white/10"
          }`}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill={isFavorite ? "currentColor" : "none"}
          >
            <path
              d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <button
          onClick={onToggleBookmark}
          aria-label={isBookmarked ? "책갈피 해제" : "책갈피"}
          aria-pressed={isBookmarked}
          title={isBookmarked ? "책갈피 해제" : "책갈피로 표시"}
          className={`rounded-lg p-2 min-h-[44px] min-w-[44px] flex items-center justify-center transition-colors ${
            isBookmarked
              ? "text-[#c8d1ff] bg-white/10"
              : "text-white/80 hover:bg-white/10"
          }`}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill={isBookmarked ? "currentColor" : "none"}
          >
            <path
              d="M6 2h12a1 1 0 011 1v19l-7-4-7 4V3a1 1 0 011-1z"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
    </header>
  );
}

export function ViewerBottomBar({
  visible,
  barClass,
  scrollProgress,
  siblings,
  yearLabel,
  index,
  hasPrev,
  hasNext,
  onOpenDrawer,
  onPrev,
  onNext,
}: {
  visible: boolean;
  barClass: string;
  scrollProgress: number;
  siblings: StoryListItem[];
  yearLabel: string;
  index: number;
  hasPrev: boolean;
  hasNext: boolean;
  onOpenDrawer: () => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  return (
    <div
      data-viewer-toolbar
      inert={!visible}
      className={`absolute bottom-0 left-0 right-0 z-10 border-t border-white/10 bg-[#13101f]/95 backdrop-blur-md transition-all duration-200 ${barClass}`}
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="h-[2px] bg-white/5">
        <div
          className="h-full bg-[var(--color-brand)] transition-[width] duration-150"
          style={{ width: `${scrollProgress * 100}%` }}
        />
      </div>
      {siblings.length >= 2 && (
        <button
          onClick={onOpenDrawer}
          className="w-full flex items-center justify-center gap-2 px-4 py-2 text-xs text-white/50 hover:text-white/80 hover:bg-white/5"
        >
          <span className="truncate">{yearLabel} 회차 목록</span>
          <span className="text-[var(--color-brand-soft)]/80 shrink-0">
            {index + 1}/{siblings.length}
          </span>
        </button>
      )}
      <div className="flex items-center justify-between px-2 pb-1.5">
        <button
          onClick={onPrev}
          disabled={!hasPrev}
          className={`rounded-lg px-3 py-1.5 text-[13px] min-h-[40px] transition-colors ${
            hasPrev
              ? "text-white/80 hover:bg-white/10"
              : "text-white/15 cursor-not-allowed"
          }`}
        >
          {hasPrev && index === 0 ? "이전 작품 마지막 화" : "이전 화"}
        </button>
        <button
          onClick={onNext}
          disabled={!hasNext}
          className={`rounded-lg px-3 py-1.5 text-[13px] min-h-[40px] transition-colors ${
            hasNext
              ? "text-white/80 hover:bg-white/10"
              : "text-white/15 cursor-not-allowed"
          }`}
        >
          {hasNext && index === siblings.length - 1 ? "다음 작품 첫 화" : "다음 화"}
        </button>
      </div>
    </div>
  );
}

export function ViewerToast({ message }: { message: string }) {
  return (
    <div role="status" className="fixed top-16 left-0 right-0 z-[80] flex justify-center px-4 pointer-events-none">
      <div className="rounded-lg border border-white/10 bg-[#13101f]/95 backdrop-blur-md px-4 py-2 text-sm text-white/85 shadow-lg animate-fade-in">
        {message}
      </div>
    </div>
  );
}

export function TapHint() {
  return (
    <div
      className="fixed inset-x-0 bottom-24 z-[78] flex justify-center pointer-events-none"
      role="status"
    >
      <div className="rounded-full bg-white/10 backdrop-blur-md px-4 py-2 text-[12px] text-white/85 animate-tap-hint">
        화면을 탭하면 메뉴가 다시 떠요
      </div>
    </div>
  );
}

export function ResumeBanner({
  resumePercent,
  onReset,
  onDismiss,
  onHoldChange,
}: {
  resumePercent: number;
  onReset: () => void;
  onDismiss: () => void;
  onHoldChange: (hold: boolean) => void;
}) {
  return (
    <div className="fixed top-16 left-0 right-0 z-[75] flex justify-center px-4 pointer-events-none">
      <div
        className="pointer-events-auto inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#13101f]/95 backdrop-blur-md px-3 py-2 text-sm text-white/85 shadow-lg animate-fade-in-up"
        onPointerEnter={() => onHoldChange(true)}
        onPointerLeave={() => onHoldChange(false)}
        onFocusCapture={() => onHoldChange(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            onHoldChange(false);
          }
        }}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          className="text-[var(--color-brand-soft)]"
        >
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.8" />
          <path
            d="M12 7v5l3 2"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
        <span>{resumePercent}% 지점부터 이어 보는 중</span>
        <button
          onClick={onReset}
          className="rounded-md bg-white/10 px-2 py-1 text-xs text-white/85 hover:bg-white/20"
        >
          처음부터
        </button>
        <button
          onClick={onDismiss}
          aria-label="알림 닫기"
          className="rounded-md p-1 text-white/55 hover:text-white/85 hover:bg-white/10"
        >
          <svg width="14" height="14" viewBox="0 0 16 16" fill="none">
            <path
              d="M3 3l10 10M13 3L3 13"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
        </button>
      </div>
    </div>
  );
}

export function ViewerHelpButton({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      onClick={onOpen}
      aria-label="키보드 단축키"
      title="키보드 단축키 (?)"
      className="hidden lg:grid place-items-center absolute right-4 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-white/5 hover:bg-white/15 text-white/60 hover:text-white text-sm font-bold"
    >
      ?
    </button>
  );
}
