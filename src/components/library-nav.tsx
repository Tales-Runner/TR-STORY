"use client";

import Link from "next/link";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

type LibraryPage = "stories" | "records";

// 실제 글자 너비로 표시선을 이동한다. 웹폰트 로딩과 화면 회전에도 위치를 맞춘다.
export function useSelectionLine<T extends HTMLElement>(selected: string) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const group = ref.current;
    if (!group) return;
    const active = group.querySelector<HTMLElement>('[aria-current="page"], [aria-pressed="true"]');
    if (!active) return;
    const measure = () => {
      group.style.setProperty("--line-left", active.offsetLeft + "px");
      group.style.setProperty("--line-width", active.offsetWidth + "px");
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(group);
    for (const child of group.children) observer.observe(child);
    return () => observer.disconnect();
  }, [selected]);
  return ref;
}

export function LibraryNav({ current, children, onSelect, query = "", onSearch, searchLabel = "작품, 캐릭터, 회차 검색" }: {
  current: LibraryPage;
  children?: ReactNode;
  onSelect?: (href: string) => void;
  query?: string;
  onSearch?: (query: string) => void;
  searchLabel?: string;
}) {
  // 검색어가 있으면 주소나 뒤로 가기로 들어와도 검색창을 표시한다.
  const [editingEmpty, setEditingEmpty] = useState(false);
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const value = onSearch ? query : draft;
  const change = onSearch ?? setDraft;
  const expanded = editingEmpty || !!value;

  useLayoutEffect(() => {
    if (editingEmpty) input.current?.focus();
  }, [editingEmpty]);

  const go = (href: string) => onSelect ? (e: { preventDefault(): void }) => {
    e.preventDefault();
    setEditingEmpty(false);
    onSelect(href);
  } : undefined;

  function clear() {
    setEditingEmpty(true);
    change("");
    input.current?.focus();
  }

  function close() {
    if (value) change("");
    setEditingEmpty(false);
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
  }

  return <header className="shelf-header">
    <div className="shelf-bar">
      <Link className="shelf-brand" href="/" onNavigate={go("/")}
        aria-current={current === "stories" && onSelect ? "page" : undefined}>
        테런 스토리
      </Link>
      {children}
      <nav className="shelf-tools" aria-label="주요 탐색" hidden={expanded}>
        <Link className="shelf-tab" href="/me/" prefetch={false}
          aria-current={current === "records" ? "page" : undefined}>내 서재</Link>
        <button ref={trigger} type="button" aria-label="검색" className="search-trigger"
          aria-controls="story-search" aria-expanded={expanded} onClick={() => setEditingEmpty(true)}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>
          </svg>
        </button>
      </nav>
      <form id="story-search" className="shelf-search" role="search" hidden={!expanded}
        method="get" action={(process.env.NEXT_PUBLIC_BASE_PATH ?? "") + "/"}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
          event.preventDefault();
          if (value) clear();
          else close();
        }}
        onSubmit={(event) => {
          if (value.trim() && !onSearch) return;
          event.preventDefault();
          if (value.trim()) input.current?.blur();
          else close();
        }}>
        <input ref={input} type="search" name="q" placeholder={searchLabel} aria-label={searchLabel}
          value={value} onChange={(e) => {
            setEditingEmpty(!e.target.value);
            change(e.target.value);
          }} />
        {value && <button type="button" aria-label="검색어 지우기" onClick={clear}>지우기</button>}
        <button type="button" onClick={close}>취소</button>
      </form>
    </div>
  </header>;
}
