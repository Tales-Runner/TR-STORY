"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { needsPanel, type PanelLoadPlan } from "../lib/viewer-images";

/**
 * Lazy-loaded webtoon panel. Reserves vertical space until in view to keep
 * the scroll position stable as panels stream in.
 */
export function WebtoonImage({
  src,
  alt,
  width,
  height,
  plan,
  panel,
}: {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  plan: PanelLoadPlan | null;
  panel: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [started, setStarted] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);
  const sized = Number.isSafeInteger(width) && Number.isSafeInteger(height) &&
    (width ?? 0) > 0 && (height ?? 0) > 0;
  const requested = needsPanel(panel, sized, plan) || started || loaded || errored;
  const enabled = !!plan;
  const nativeLazy = enabled && typeof IntersectionObserver === "undefined";

  const checkCachedImage = useCallback((image: HTMLImageElement | null) => {
    // 복원 범위가 바뀌어도 이미 시작한 요청과 그 오류를 놓치지 않는다.
    if (image?.loading === "eager") setStarted(true);
    // A cached panel can finish loading before React attaches its handlers.
    if (!image?.complete || !image.currentSrc) return;
    if (image.naturalWidth > 0) setLoaded(true);
    else setErrored(true);
  }, []);

  useEffect(() => {
    if (!enabled || requested || nativeLazy) return;
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setStarted(true);
          io.disconnect();
        }
      },
      { root: el.closest("[data-viewer-scroll]"), rootMargin: "1000px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [enabled, requested, nativeLazy]);

  return (
    <div
      ref={ref}
      data-panel={panel}
      data-sized={sized}
      data-requested={requested}
      data-ready={loaded || errored}
      data-loaded={loaded}
      className="w-full leading-[0] bg-[#0a0612]"
      style={sized ? { aspectRatio: `${width} / ${height}` } : { minHeight: loaded ? undefined : 400 }}
    >
      {(requested || nativeLazy) && !errored && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          ref={checkCachedImage}
          src={src}
          alt={alt}
          width={sized ? width : undefined}
          height={sized ? height : undefined}
          loading={requested ? "eager" : "lazy"}
          fetchPriority={panel === plan?.first ? "high" : "auto"}
          // Referer 를 보내지 않아 원본 CDN 의 핫링크(Referer) 차단에 견딘다.
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={() => setErrored(true)}
          className="w-full h-auto block select-none"
          draggable={false}
        />
      )}
      {errored && (
        <div
          className="sticky top-0 flex flex-col items-center justify-center gap-3 text-sm leading-normal text-white/80"
          style={{ height: sized ? "min(100%, 400px)" : 400 }}
        >
          <p role="status">{panel + 1}번째 이미지를 불러오지 못했어요.</p>
          <button
            type="button"
            aria-label={`${panel + 1}번째 이미지 다시 불러오기`}
            onClick={(event) => {
              event.stopPropagation();
              setStarted(true);
              setErrored(false);
            }}
            className="min-h-11 rounded-lg bg-[var(--color-brand)] px-4 font-semibold text-white hover:brightness-125 active:brightness-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            다시 불러오기
          </button>
        </div>
      )}
    </div>
  );
}
