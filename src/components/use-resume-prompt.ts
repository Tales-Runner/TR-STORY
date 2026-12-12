"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const RESUME_AUTO_DISMISS_MS = 6000;

export function useResumePrompt({
  storyId,
}: {
  storyId: number;
}) {
  const [resumePercent, setResumePercent] = useState<number | null>(null);
  const [resumeHoldOpen, setResumeHoldOpen] = useState(false);
  const resumeTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const dismissResume = useCallback(() => {
    setResumePercent(null);
    setResumeHoldOpen(false);
    clearTimeout(resumeTimerRef.current);
  }, []);

  useEffect(() => {
    if (resumePercent === null) return;
    if (resumeHoldOpen) {
      clearTimeout(resumeTimerRef.current);
      return;
    }
    clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = setTimeout(
      () => setResumePercent(null),
      RESUME_AUTO_DISMISS_MS
    );
    return () => clearTimeout(resumeTimerRef.current);
  }, [resumePercent, resumeHoldOpen]);

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    setResumePercent(null);
    setResumeHoldOpen(false);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [storyId]);

  return {
    resumePercent,
    setResumePercent,
    dismissResume,
    setResumeHoldOpen,
  };
}
