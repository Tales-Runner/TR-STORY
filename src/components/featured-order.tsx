import Link from "next/link";
import { useLayoutEffect, useRef, type CSSProperties, type KeyboardEvent } from "react";
import { previewStep, type FeaturedPreview } from "@/lib/featured-preview";
import { readingPath, type ReadingRoute } from "@/lib/list-navigation";
import { previewScene } from "@/lib/series";
import { seriesPath } from "@/lib/series-pages";
import { useSelectionLine } from "./library-nav";

export function FeaturedRoutes({ active, onSelect }: {
  active: ReadingRoute;
  onSelect: (route: ReadingRoute) => void;
}) {
  const tabs = useSelectionLine<HTMLDivElement>(String(active));
  return (
    <div ref={tabs} className="feature-routes selection-line" role="group" aria-label="정주행 순서 선택"
      onKeyDown={event => {
        const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
        const i = buttons.indexOf(event.target as HTMLButtonElement);
        const direction = previewStep(event, i, buttons.length);
        if (direction === null) return;
        event.preventDefault();
        const target = buttons[(i + direction + buttons.length) % buttons.length];
        target.focus({ preventScroll: true });
        target.click();
      }}>
      <button type="button" aria-pressed={active === 1} onClick={() => onSelect(1)}>시즌 1</button>
      <button type="button" aria-pressed={active === 2} onClick={() => onSelect(2)}>시즌 2부터</button>
      <button type="button" aria-pressed={active === "chaos"} onClick={() => onSelect("chaos")}>카오스</button>
    </div>
  );
}

interface FeaturedOrderProps {
  previews: FeaturedPreview[];
  index: number;
  route: ReadingRoute;
  onMove: (by: number) => void;
  onPause: () => void;
}

// 카오스 7작품이 모두 들어가도 데스크톱은 세로 목록이다.
const verticalOrder = (group: HTMLElement) => getComputedStyle(group).display === "grid";

function alignOrder(group: HTMLElement, smooth: boolean) {
  const selected = group.querySelector<HTMLElement>('[data-selected="true"]');
  if (!selected) return;
  const vertical = verticalOrder(group);
  const left = vertical ? 0 : selected.offsetLeft - (group.clientWidth - selected.offsetWidth) / 2;
  let top = 0;
  if (vertical) {
    const bottom = selected.offsetTop + selected.offsetHeight;
    top = Math.min(selected.offsetTop, Math.max(group.scrollTop, bottom - group.clientHeight));
  }
  // 멀리 떨어진 작품으로 이동하거나 화면 너비가 바뀌면 바로 맞춘다.
  const nearby = Math.abs(left - group.scrollLeft) <= group.clientWidth &&
    Math.abs(top - group.scrollTop) <= group.clientHeight;
  const animate = smooth && nearby && !matchMedia("(prefers-reduced-motion: reduce)").matches;
  group.scrollTo({ left, top, behavior: animate ? "smooth" : "instant" });
}

export function FeaturedOrder({ previews, index, route, onMove, onPause }: FeaturedOrderProps) {
  const chaos = route === "chaos";
  const list = useRef<HTMLDivElement>(null);
  const previousRoute = useRef<ReadingRoute | null>(null);

  useLayoutEffect(() => {
    const group = list.current;
    if (!group) return;
    alignOrder(group, previousRoute.current === route);
    previousRoute.current = route;
  }, [index, route]);

  useLayoutEffect(() => {
    const group = list.current;
    if (!group) return;
    let width = group.clientWidth;
    let height = group.clientHeight;
    const observer = new ResizeObserver(() => {
      if (width === group.clientWidth && height === group.clientHeight) return;
      width = group.clientWidth;
      height = group.clientHeight;
      alignOrder(group, false);
    });
    observer.observe(group);
    return () => observer.disconnect();
  }, []);

  function select(target: number) {
    const current = chaos ? (target + previews.length) % previews.length : target;
    if (current === index && list.current) alignOrder(list.current, true);
    onMove(target - index);
  }

  function moveWithKeys(event: KeyboardEvent<HTMLDivElement>) {
    const group = event.currentTarget;
    const control = event.target as HTMLElement;
    const entry = control.closest(".feature-entry");
    if (!entry) return;
    const focused = Array.from(group.children).indexOf(entry);
    const by = previewStep(event, focused, previews.length, verticalOrder(group));
    if (by === null) return;
    event.preventDefault();
    select(focused + by);
    const selector = control.matches("a") ? "a" : "button";
    requestAnimationFrame(() => {
      group.querySelector<HTMLElement>('[data-selected="true"] ' + selector)?.focus({ preventScroll: true });
    });
  }

  return (
    <div className="feature-order" ref={list} onKeyDown={moveWithKeys} onPointerDown={onPause}
      style={{ "--position": index } as CSSProperties} role="group" aria-label="작품 읽는 순서">
      {previews.map(({ work: item, status }, i) =>
        <div className="feature-entry" key={item.id} data-selected={i === index}>
          <button className="feature-preview" type="button" aria-pressed={i === index}
            aria-label={[item.label, "미리보기", status].filter(Boolean).join(" ")} onClick={() => select(i)}>
            <span className="feature-number">{String(i + 1).padStart(2, "0")}</span>
            <span className="feature-thumb">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img alt="" src={previewScene(item).thumbnail} width={72} height={41} draggable={false} referrerPolicy="no-referrer"/>
            </span>
            <strong>{chaos ? item.label.replace(/^카오스 /, "") : item.label}</strong>
          </button>
          <Link className="feature-list" prefetch={false} href={readingPath(seriesPath(item.id), chaos)}
            aria-label={item.label + " 회차 목록 " + item.episodes.length + "편"}>
            <span className="feature-count">{item.episodes.length}편</span>
            <span className="feature-list-label">회차 목록</span>
            {status && <small>{status}</small>}
          </Link>
        </div>)}
    </div>
  );
}
