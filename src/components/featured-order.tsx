import Link from "next/link";
import { useEffect, useRef, type CSSProperties, type KeyboardEvent } from "react";
import { readingPath, type ReadingRoute } from "@/lib/list-navigation";
import { previewScene, type StorySeries } from "@/lib/series";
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
        const direction = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
        if (!direction) return;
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
  works: StorySeries[];
  index: number;
  route: ReadingRoute;
  onMove: (by: number) => void;
}

export function FeaturedOrder({ works, index, route, onMove }: FeaturedOrderProps) {
  const chaos = route === "chaos";
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const group = list.current;
    const selected = group?.querySelector<HTMLDivElement>('[data-selected="true"]');
    if (!group || !selected) return;
    const center = (smooth: boolean) => {
      const vertical = group.scrollHeight > group.clientHeight;
      const left = vertical ? 0 : selected.offsetLeft - (group.clientWidth - selected.offsetWidth) / 2;
      let top = group.scrollTop;
      if (vertical) {
        const bottom = selected.offsetTop + selected.offsetHeight;
        if (selected.offsetTop < top) top = selected.offsetTop;
        else if (bottom > top + group.clientHeight) top = bottom - group.clientHeight;
      }
      const animate = smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches;
      group.scrollTo({ left, top, behavior: animate ? "smooth" : "instant" });
    };
    center(true);
    let width = group.clientWidth;
    let height = group.clientHeight;
    const observer = new ResizeObserver(() => {
      if (width === group.clientWidth && height === group.clientHeight) return;
      width = group.clientWidth;
      height = group.clientHeight;
      center(false);
    });
    observer.observe(group);
    return () => observer.disconnect();
  }, [index, route]);

  function moveWithKeys(event: KeyboardEvent<HTMLDivElement>) {
    const group = event.currentTarget;
    const vertical = group.scrollHeight > group.clientHeight;
    if (!["ArrowRight", "ArrowLeft"].includes(event.key) &&
        !(vertical && ["ArrowDown", "ArrowUp"].includes(event.key))) return;
    event.preventDefault();
    onMove(event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1);
    requestAnimationFrame(() => {
      group.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
  }

  return (
    <div className="feature-order" ref={list} onKeyDown={moveWithKeys}
      style={{ "--position": index } as CSSProperties} role="group" aria-label="작품 읽는 순서">
      {works.map((item, i) =>
        <div className="feature-entry" key={item.id} data-selected={i === index}>
          <button className="feature-preview" type="button" aria-pressed={i === index}
            aria-label={item.label + " 미리보기"} onClick={() => onMove(i - index)}>
            <span className="feature-number">{String(i + 1).padStart(2, "0")}</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt="" src={previewScene(item).thumbnail} width={72} height={41} referrerPolicy="no-referrer"/>
            <strong>{chaos ? item.label.replace(/^카오스 /, "") : item.label}</strong>
          </button>
          <Link className="feature-list" prefetch={false} href={readingPath(seriesPath(item.id), chaos)}
            aria-label={item.label + " 회차 목록 " + item.episodes.length + "편"}>
            <span>{item.episodes.length}편</span><span>회차 목록</span>
          </Link>
        </div>)}
    </div>
  );
}
