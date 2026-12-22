"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { formatDate } from "@/lib/format";
import { episodeTitleInSeries } from "@/lib/series";
import type { SortOrder } from "@/lib/story-selectors";
import { useFocusTrap } from "@/lib/use-focus-trap";
import type { StoryListItem } from "@/lib/types";

const orderKey = "tr-story-drawer-sort";

function preferredOrder(): SortOrder {
  try {
    return sessionStorage.getItem(orderKey) === "desc" ? "desc" : "asc";
  } catch { return "asc"; }
}

export function EpisodeDrawer({
  yearLabel,
  episodes,
  currentId,
  readIds,
  onSelect,
  onClose,
}: {
  yearLabel: string;
  episodes: StoryListItem[];
  currentId: number;
  readIds: Set<number>;
  onSelect: (id: number) => void;
  onClose: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [sort, setSort] = useState(preferredOrder);
  const displayed = sort === "asc" ? episodes : [...episodes].reverse();
  const titleId = "episode-drawer-title";

  function changeOrder(order: SortOrder) {
    if (listRef.current) listRef.current.scrollTop = 0;
    setSort(order);
    try { sessionStorage.setItem(orderKey, order); } catch { /* 현재 목록에서는 계속 정렬한다. */ }
  }

  useFocusTrap(true, rootRef);
  useLayoutEffect(() => {
    const list = listRef.current;
    const active = list?.querySelector<HTMLElement>('[aria-current="true"]');
    if (list && active) list.scrollTop = active.offsetTop - (list.clientHeight - active.offsetHeight) / 2;
  }, [currentId]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div ref={rootRef} role="dialog" aria-modal="true" aria-labelledby={titleId}
      className="fixed inset-0 z-[80]" onClick={onClose}>
      <div className="absolute inset-0 bg-black/60 animate-fade-in" />
      <div className="episode-drawer animate-slide-up" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-title">
          <h3 id={titleId}>{yearLabel} <span>{episodes.length}편</span></h3>
          <button type="button" onClick={onClose} aria-label="회차 목록 닫기">닫기</button>
        </div>
        {episodes.length > 1 && <div className="drawer-order" role="group" aria-label="회차 정렬">
          <button type="button" aria-pressed={sort === "asc"} onClick={() => changeOrder("asc")}>첫 회부터</button>
          <button type="button" aria-pressed={sort === "desc"} onClick={() => changeOrder("desc")}>최신순</button>
        </div>}
        <div ref={listRef} className="drawer-episodes">
          {displayed.map((ep) => {
            const active = ep.id === currentId;
            const read = readIds.has(ep.id);
            return <button type="button" key={ep.id} aria-current={active || undefined}
              onClick={() => {
                if (!active) onSelect(ep.id);
                onClose();
              }}>
              {ep.thumbnail && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={ep.thumbnail} alt="" width={80} height={45} loading="lazy" referrerPolicy="no-referrer" />
              )}
              <span>
                <strong>{episodeTitleInSeries(ep.subject, yearLabel)}</strong>
                <small>{formatDate(ep.openDt)}</small>
              </span>
              {active ? <em>읽는 중</em> : read && <em>읽음</em>}
            </button>;
          })}
        </div>
      </div>
    </div>
  );
}
