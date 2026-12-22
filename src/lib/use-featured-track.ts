"use client";

import { useEffect, useEffectEvent, useRef, useState, type DragEvent, type MouseEvent, type PointerEvent } from "react";

// 목록에서 돌아오면 이 탭에서 고른 추천작을 유지한다.
let lastSelection = 0;
type Drag = { id: number; x: number; y: number; offset: number; width: number };
const translate = (x: number) => "translateX(" + x + "px)";
const reduce = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useFeaturedTrack(count: number) {
  const art = useRef<HTMLAnchorElement>(null);
  const drag = useRef<Drag | null>(null);
  const swiped = useRef(false);
  const [selection, select] = useState(() => lastSelection);
  const [paused, setPaused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const index = selection % (count || 1);
  const wrap = (by: number) => (index + by + count) % count;

  function clear() {
    art.current?.querySelectorAll("img").forEach(image => {
      image.getAnimations().forEach(a => { if (a.id === "feature-turn") a.cancel(); });
      image.style.removeProperty("transform");
      image.style.removeProperty("opacity");
    });
  }

  function move(by: number, offset = 0, revert = false) {
    const track = art.current;
    if (!track || !by || count < 2) return;
    const to = wrap(by);
    const box = track.getBoundingClientRect();
    const width = box.width;
    if (!width) return;
    const side = Math.sign(by) * width;
    // 넘기는 도중 반대로 누르면 진행 중이던 두 장의 위치에서 되돌린다.
    if (!offset && track.children[to].getAnimations().some(a => a.id === "feature-turn")) {
      const current = track.children[index].getBoundingClientRect().left - box.left;
      if (current * side < 0) offset = current;
    }
    clear();
    if (!reduce()) {
      const distance = revert ? Math.abs(offset) : width - Math.abs(offset);
      const options = {
        id: "feature-turn",
        duration: 200 + 260 * distance / width,
        easing: offset ? "cubic-bezier(.15,.62,.3,1)" : "cubic-bezier(.32,.14,.34,1)",
      };
      // 나란히 붙인 두 표지만 손을 뗀 위치에서부터 남은 거리만큼 이동한다.
      const slide = (i: number, from: number, end: number) => {
        track.children[i].animate([
          { transform: translate(from), opacity: 1 }, { transform: translate(end), opacity: 1 },
        ], options);
      };
      slide(index, offset, revert ? 0 : -side);
      slide(to, side + offset, revert ? side : 0);
    }
    if (!revert) {
      lastSelection = to;
      select(to);
    }
  }

  function finish(event: PointerEvent<HTMLAnchorElement>, cancelled = false) {
    const gesture = drag.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    drag.current = null;
    const { offset, width } = gesture;
    if (!offset) {
      if (swiped.current) clear();
      return;
    }
    move(-Math.sign(offset), offset, cancelled || Math.abs(offset) < Math.min(64, width * .16));
  }

  const advance = useEffectEvent(() => {
    if (!drag.current) move(1);
  });

  // 화면에서 벗어나거나 다른 탭에 있는 동안에는 시간을 세지 않는다.
  useEffect(() => {
    const node = art.current;
    if (!node || paused || hovered || count < 2) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let visible = false;
    let timer: number | undefined;
    function schedule() {
      window.clearTimeout(timer);
      if (visible && !document.hidden && !motion.matches) {
        timer = window.setTimeout(advance, 7000);
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= 0.5;
      schedule();
    }, { threshold: 0.5 });
    observer.observe(node);
    document.addEventListener("visibilitychange", schedule);
    motion.addEventListener("change", schedule);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener("visibilitychange", schedule);
      motion.removeEventListener("change", schedule);
    };
  }, [index, count, paused, hovered]);

  function choose(by: number) {
    setPaused(true);
    move(by);
  }

  return { index, choose, paused, setPaused, setHovered, handlers: {
    ref: art,
    onPointerDown(event: PointerEvent<HTMLAnchorElement>) {
      if (!event.isPrimary || event.button !== 0 || count < 2) return;
      swiped.current = false;
      const { currentTarget, pointerId: id, clientX: x, clientY: y } = event;
      currentTarget.setPointerCapture(id);
      drag.current = { id, x, y, offset: 0, width: currentTarget.clientWidth };
    },
    onPointerMove(event: PointerEvent<HTMLAnchorElement>) {
      const g = drag.current;
      if (!g || g.id !== event.pointerId) return;
      const dx = event.clientX - g.x;
      if (!swiped.current) {
        if (Math.abs(dx) < 7 || Math.abs(dx) <= Math.abs(event.clientY - g.y)) return;
        swiped.current = true;
        setPaused(true);
        clear();
      }
      g.offset = Math.max(-g.width, Math.min(g.width, dx));
      if (reduce()) return;
      const side = -Math.sign(g.offset);
      event.currentTarget.querySelectorAll("img").forEach((image, i) => {
        const visible = i === index || i === wrap(side);
        image.style.opacity = visible ? "1" : "0";
        image.style.transform = translate(g.offset + (i === index ? 0 : side * g.width));
      });
    },
    onPointerUp: (event: PointerEvent<HTMLAnchorElement>) => finish(event),
    onLostPointerCapture: (event: PointerEvent<HTMLAnchorElement>) => finish(event, true),
    onPointerCancel: (event: PointerEvent<HTMLAnchorElement>) => finish(event, true),
    onClick(event: MouseEvent<HTMLAnchorElement>) {
      if (event.detail && swiped.current) event.preventDefault();
    },
    onDragStart: (event: DragEvent<HTMLAnchorElement>) => event.preventDefault(),
  } };
}
