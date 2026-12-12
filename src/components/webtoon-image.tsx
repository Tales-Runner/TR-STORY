"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Lazy-loaded webtoon panel. Reserves vertical space until in view to keep
 * the scroll position stable as panels stream in.
 */
export function WebtoonImage({
  src,
  alt,
  priority,
  panel,
}: {
  src: string;
  alt: string;
  priority?: boolean;
  panel: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(!!priority);
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);

  const checkCachedImage = useCallback((image: HTMLImageElement | null) => {
    // A cached panel can finish loading before React attaches its handlers.
    if (!image?.complete || !image.currentSrc) return;
    if (image.naturalWidth > 0) setLoaded(true);
    else setErrored(true);
  }, []);

  useEffect(() => {
    if (inView) return;
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          io.disconnect();
        }
      },
      { rootMargin: "1000px 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [inView]);

  return (
    <div
      ref={ref}
      data-panel={panel}
      data-ready={loaded || errored}
      data-loaded={loaded}
      className="w-full leading-[0] bg-[#0a0612]"
      style={{ minHeight: loaded ? undefined : 400 }}
    >
      {(inView || priority) && !errored && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img
          ref={checkCachedImage}
          src={src}
          alt={alt}
          loading={priority ? "eager" : "lazy"}
          // Referer 를 보내지 않아 원본 CDN 의 핫링크(Referer) 차단에 견딘다.
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={() => setErrored(true)}
          className="w-full h-auto block select-none"
          draggable={false}
        />
      )}
      {errored && (
        <div className="flex min-h-[400px] flex-col items-center justify-center gap-3 text-sm leading-normal text-white/80">
          <p role="status">{panel + 1}번째 이미지를 불러오지 못했어요.</p>
          <button
            type="button"
            aria-label={`${panel + 1}번째 이미지 다시 불러오기`}
            onClick={(event) => {
              event.stopPropagation();
              setInView(true);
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
