"use client";

import { useEffect, useEffectEvent, useRef, useState, type DragEvent, type MouseEvent, type PointerEvent } from "react";
import { shouldTurnPreview } from "./featured-preview";

type Drag = { id: number; x: number; y: number; time: number; offset: number; width: number };
const translate = (x: number) => `translate3d(${x * 100}%, 0, 0)`;
const depth = -.32;

function layers(track: HTMLElement, i: number) {
  const page = track.children[i] as HTMLElement;
  const picture = page.querySelector<HTMLElement>(".feature-picture")!;
  return { page, picture };
}
const reduce = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useFeaturedTrack(count: number, initial: number, onMove: (next: number) => void) {
  const art = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const swiped = useRef(false);
  const [selection, select] = useState<number | null>(null);
  const [paused, setPaused] = useState(true);
  const [hovered, setHovered] = useState(false);
  const index = (selection ?? initial) % (count || 1);
  const wrap = (by: number) => (index + by + count) % count;

  function clear() {
    const track = art.current;
    if (!track) return;
    for (const animation of track.getAnimations({ subtree: true })) {
      if (animation.id === "feature-turn") animation.cancel();
    }
    for (let i = 0; i < track.childElementCount; i++) {
      const { page, picture } = layers(track, i);
      page.style.removeProperty("transform");
      page.style.removeProperty("visibility");
      picture.style.removeProperty("transform");
    }
  }

  // 한 화면 너비를 1로 둔다. 드래그와 자동 전환 모두 같은 비율로 원화를 움직인다.
  function move(by: number, offset = 0, revert = false) {
    const track = art.current;
    if (!track || !by || count < 2) return;
    const to = wrap(by);
    if (to === index) return;
    const side = Math.sign(by);
    // 연속으로 누르면 화면에 걸쳐 있는 표지의 현재 위치에서 이어 간다.
    const positions = new Map([[index, offset], [to, side + offset]]);
    if (!offset && track.children[index].getAnimations().some(a => a.id === "feature-turn")) {
      const box = track.getBoundingClientRect();
      const visible = new Map<number, number>();
      Array.from(track.children).forEach((page, i) => {
        if (!page.getAnimations().some(a => a.id === "feature-turn")) return;
        const x = (page.getBoundingClientRect().left - box.left) / box.width;
        if (Math.abs(x) < 1) visible.set(i, x);
      });
      if (visible.size) {
        for (const [i, x] of visible) positions.set(i, x);
        if (!visible.has(to)) {
          const edge = side > 0 ? Math.max(...visible.values()) : Math.min(...visible.values());
          positions.set(to, edge + side);
        }
        if (!visible.has(index)) positions.delete(index);
      }
    }
    clear();
    if (!reduce()) {
      const shift = revert ? offset : positions.get(to)!;
      const options = {
        id: "feature-turn",
        duration: 135 + (offset ? 175 : 245) * Math.min(1, Math.abs(shift)),
        easing: "cubic-bezier(.2,.8,.2,1)",
      };
      for (const [i, from] of positions) {
        const { page, picture } = layers(track, i);
        const end = from - shift;
        page.animate([
          { transform: translate(from), visibility: "visible" },
          { transform: translate(end), visibility: "visible" },
        ], options);
        picture.animate([{ transform: translate(depth * from) }, { transform: translate(depth * end) }], options);
      }
    }
    if (!revert) {
      select(to);
      onMove(to);
    }
  }

  function finish(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    const gesture = drag.current;
    if (!gesture || gesture.id !== event.pointerId) return;
    drag.current = null;
    const { offset, width, time } = gesture;
    if (!offset) {
      if (swiped.current) clear();
      return;
    }
    move(-Math.sign(offset), offset / width, cancelled || !shouldTurnPreview(offset, width, event.timeStamp - time));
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

  function reset() {
    clear();
    select(null);
    setPaused(true);
    drag.current = null;
    swiped.current = false;
  }

  return { index, choose, reset, paused, setPaused, setHovered, handlers: {
    ref: art,
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      if (!event.isPrimary || event.button !== 0 || count < 2) return;
      swiped.current = false;
      const { currentTarget, pointerId: id, clientX: x, clientY: y } = event;
      // 링크에서 포인터를 잡아야 드래그하지 않은 탭이 해당 회차로 연결된다.
      const control = (event.target as Element).closest("a") ?? currentTarget;
      control.setPointerCapture(id);
      drag.current = { id, x, y, time: event.timeStamp, offset: 0, width: currentTarget.clientWidth };
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      const g = drag.current;
      if (!g || g.id !== event.pointerId) return;
      const dx = event.clientX - g.x;
      if (!swiped.current) {
        const dy = event.clientY - g.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
        swiped.current = true;
        if (Math.abs(dx) <= Math.abs(dy)) {
          drag.current = null;
          return;
        }
        setPaused(true);
        clear();
      }
      g.offset = Math.max(-g.width, Math.min(g.width, dx));
      if (reduce()) return;
      const side = -Math.sign(g.offset);
      for (let i = 0; i < count; i++) {
        const { page, picture } = layers(event.currentTarget, i);
        if (i !== index && i !== wrap(side)) {
          page.style.removeProperty("visibility");
          continue;
        }
        const position = g.offset / g.width + (i === index ? 0 : side);
        page.style.visibility = "visible";
        page.style.transform = translate(position);
        picture.style.transform = translate(depth * position);
      }
    },
    onPointerUp: (event: PointerEvent<HTMLDivElement>) => finish(event),
    onLostPointerCapture: (event: PointerEvent<HTMLDivElement>) => finish(event, true),
    onPointerCancel: (event: PointerEvent<HTMLDivElement>) => finish(event, true),
    onClickCapture(event: MouseEvent<HTMLDivElement>) {
      if (event.detail && swiped.current) event.preventDefault();
    },
    onDragStart: (event: DragEvent<HTMLDivElement>) => event.preventDefault(),
  } };
}
