"use client";

import { useLayoutEffect, useRef } from "react";

type Screen = "library" | "series" | "reader";
const depth: Record<Screen, number> = { library: 0, series: 1, reader: 2 };

// 이 탭에서 마지막으로 표시한 화면. 첫 방문과 새로고침은 즉시 보여 준다.
let previous: { screen: Screen; key: string; position: number } | undefined;

let coverEntry: { pathname: string; src: string; rect: DOMRect } | undefined;

export function rememberReadingCover(image: HTMLImageElement | null, href: string) {
  coverEntry = undefined;
  if (!image?.naturalWidth || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const rect = image.getBoundingClientRect();
  if (!rect.width || !rect.height || rect.bottom <= 0 || rect.top >= window.innerHeight) return;
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  coverEntry = { pathname: basePath + href, src: image.src, rect };
}

function playCoverEntry(element: HTMLElement, screen: Screen) {
  const entry = coverEntry;
  coverEntry = undefined;
  if (!entry || entry.pathname !== window.location.pathname || screen === "reader") return false;

  const selector = screen === "series" ? ".series-art" : '.shelf-cover img:not([data-active="false"])';
  const image = Array.from(element.querySelectorAll<HTMLImageElement>(selector))
    .find((item) => item.src === entry.src);
  if (!image) return false;
  const target = image.closest(".shelf-cover") ?? image;
  const rect = target.getBoundingClientRect();
  if (!rect.width || !rect.height || rect.bottom <= 0 || rect.top >= window.innerHeight) return false;

  const x = entry.rect.left - rect.left;
  const y = entry.rect.top - rect.top;
  const scaleX = entry.rect.width / rect.width;
  const scaleY = entry.rect.height / rect.height;
  target.animate([
    { transformOrigin: "top left", transform: `translate(${x}px, ${y}px) scale(${scaleX}, ${scaleY})`, position: "relative", zIndex: 1 },
    { transformOrigin: "top left", transform: "none", position: "relative", zIndex: 1 },
  ], { id: "reading-cover-entry", duration: 310, easing: "cubic-bezier(.24,.76,.28,1)" });
  return true;
}

export function useReadingEntry<T extends HTMLElement>(screen: Screen, key: string | null, position = 0) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || key === null) return;
    const from = previous;
    previous = { screen, key, position };
    if (!from || (screen === from.screen && key === from.key)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      coverEntry = undefined;
      return;
    }
    if (playCoverEntry(element, screen)) {
      const details = element.querySelector(".series-info");
      details?.animate([{ opacity: 0, translate: "0 16px" }, { opacity: 1, translate: "0 0" }],
        { duration: 330, delay: 60, fill: "backwards", easing: "cubic-bezier(.2,.8,.2,1)" });
      return;
    }

    const tab = screen === "library" && from.screen === "library";
    const back = depth[screen] < depth[from.screen] ||
      (screen === "reader" && from.screen === screen && position < from.position);
    const reverse = tab ? position < from.position : back;
    const offset = (reverse ? "-" : "") + (tab ? "32px" : "24px") + " 0";
    for (const animation of element.getAnimations()) {
      if (animation.id === "reading-entry") animation.cancel();
    }
    element.animate(
      [{ translate: offset, opacity: 0.25 }, { translate: "0 0", opacity: 1 }],
      { id: "reading-entry", duration: tab ? 350 : 310, easing: "cubic-bezier(.2,.8,.2,1)" }
    );
  }, [screen, key, position]);
  return ref;
}
