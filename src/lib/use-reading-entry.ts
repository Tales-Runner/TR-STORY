"use client";

import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef } from "react";

type Screen = "library" | "series" | "reader";
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let origin: { href: string; src: string; scroll: number; featured: boolean } | undefined;
let pending: { finish: (page: HTMLElement, screen: Screen) => void; cancel: () => void } | undefined;

function coverBox(image: HTMLImageElement) {
  const element = image.closest<HTMLElement>(".shelf-cover") ?? image;
  const rect = element.getBoundingClientRect();
  if (!rect.width || !rect.height || rect.bottom <= 0 || rect.top >= window.innerHeight
    || rect.right <= 0 || rect.left >= window.innerWidth) return null;
  return { element, rect, panel: image.closest(".series-page")?.getBoundingClientRect() };
}

// 표지와 회차 화면을 같은 좌표에서 같은 비율로 움직인다.
function alignWithCover(tile: DOMRect, detail: NonNullable<ReturnType<typeof coverBox>>) {
  const { rect, panel } = detail;
  if (!panel) return;
  const scale = tile.width / rect.width;
  const x = tile.left - panel.left - (rect.left - panel.left) * scale;
  const y = tile.top - panel.top - (rect.top - panel.top) * scale;
  const edges = [rect.top - panel.top, panel.right - rect.right, panel.bottom - rect.bottom, rect.left - panel.left];
  const style = document.documentElement.style;
  style.setProperty("--work-start", "translate(" + x + "px," + y + "px) scale(" + scale + ")");
  style.setProperty("--cover-origin", edges.map(v => Math.max(0, v) + "px").join(" "));
}

export function startCover(image: HTMLImageElement | null, href: string, navigate?: () => void) {
  if (pending) {
    pending.cancel();
    return false;
  }
  if (!image?.naturalWidth || !document.startViewTransition || reduceMotion()) return false;
  const source = coverBox(image);
  if (!source) return false;
  const closing = image.matches(".series-art");
  const destination = base + href;
  if (!closing) {
    origin = {
      href: location.pathname + location.search, src: image.src,
      scroll: window.scrollY, featured: !!image.closest('.featured-art'),
    };
  }
  const saved = origin;
  if (!saved || saved.src !== image.src || (closing && saved.href !== destination)) return false;

  const root = document.documentElement;
  root.dataset.cover = closing ? "close" : "open";
  source.element.style.viewTransitionName = "chosen-cover";

  // 링크를 누른 화면을 유지한 채 새 페이지의 실제 표지 위치를 기다린다.
  let release!: () => void;
  const mounted = new Promise<void>(resolve => { release = resolve; });
  let target: HTMLElement | undefined;
  const transition = document.startViewTransition(() => {
    source.element.style.removeProperty("view-transition-name");
    navigate?.();
    return mounted;
  });
  function cancel() {
    transition.skipTransition();
    release();
  }
  // 느린 요청이나 저장소 로딩 때문에 탐색까지 붙잡지 않는다.
  const timeout = window.setTimeout(cancel, 350);
  pending = {
    cancel,
    finish(page, screen) {
      if (target || screen !== (closing ? "library" : "series")) return;
      if (location.pathname + location.search !== destination) return cancel();
      window.scrollTo({ top: closing ? saved.scroll : 0, behavior: "instant" });
      const selector = !closing ? ".series-art" : saved.featured
        ? '.featured-art img[data-active="true"]' : ".shelf-card .shelf-cover img";
      const match = Array.from(page.querySelectorAll<HTMLImageElement>(selector)).find(item => item.src === saved.src);
      const next = match && coverBox(match);
      if (!next) return cancel();
      target = next.element;
      if (closing) alignWithCover(next.rect, source);
      else alignWithCover(source.rect, next);
      target.style.viewTransitionName = "chosen-cover";
      window.clearTimeout(timeout);
      release();
    },
  };
  const cleanup = () => {
    window.clearTimeout(timeout);
    source.element.style.removeProperty("view-transition-name");
    target?.style.removeProperty("view-transition-name");
    delete root.dataset.cover;
    root.style.removeProperty("--work-start");
    root.style.removeProperty("--cover-origin");
    pending = undefined;
  };
  transition.ready.catch(() => {});
  transition.finished.then(cleanup, cleanup);
  return true;
}

export function useCoverLink() {
  const router = useRouter();
  return (event: { preventDefault(): void }, image: HTMLImageElement | null, href: string) => {
    if (startCover(image, href, () => router.push(href))) event.preventDefault();
  };
}

let previous: { screen: Screen; key: string; position: number } | undefined;

export function useReadingEntry<T extends HTMLElement>(screen: Screen, key: string | null, position = 0) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || key === null) return;
    pending?.finish(element, screen);
    const from = previous;
    previous = { screen, key, position };
    if (!from || screen !== "reader" || from.screen !== "reader" || from.key === key || reduceMotion()) return;
    const offset = position < from.position ? "-24px 0" : "24px 0";
    for (const animation of element.getAnimations()) {
      if (animation.id === "reading-entry") animation.cancel();
    }
    element.animate([{ translate: offset }, { translate: "0 0" }],
      { id: "reading-entry", duration: 320, easing: "cubic-bezier(.32,.16,.32,1)" });
  }, [screen, key, position]);
  return ref;
}
