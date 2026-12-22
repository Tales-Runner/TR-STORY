"use client";

import Link from "next/link";
import { useLayoutEffect, useRef } from "react";

const destinations = [
  ["home", "홈", "/"],
  ["stories", "스토리", "/?page=stories&sort=asc"],
  ["characters", "캐릭터", "/?page=characters"],
  ["records", "내 서재", "/me/"],
] as const;
export type LibraryPage = typeof destinations[number][0];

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

export function LibraryNav({ current, onSelect, query = "", onSearch }: {
  current: LibraryPage;
  onSelect?: (href: string) => void;
  query?: string;
  onSearch?: (query: string) => void;
}) {
  const nav = useSelectionLine<HTMLElement>(current);
  const input = useRef<HTMLInputElement>(null);
  const go = (href: string) => onSelect ? (e: { preventDefault(): void }) => {
    e.preventDefault();
    onSelect(href);
  } : undefined;

  return <header className="shelf-header">
    <div className="shelf-bar">
      <Link className="shelf-brand" href="/" onNavigate={go("/")}>
        테런 스토리
      </Link>
      <nav ref={nav} className="shelf-tools selection-line" aria-label="주요 탐색">
        {destinations.map(([key, label, href]) =>
          <Link key={key} className="shelf-tab" href={href} prefetch={false}
            onNavigate={key === "records" ? undefined : go(href)}
            aria-current={key === current ? "page" : undefined}>{label}</Link>)}
      </nav>
      <form className="shelf-search" role="search" method="get" action={(process.env.NEXT_PUBLIC_BASE_PATH ?? "") + "/"}
        onSubmit={onSearch ? (e) => { e.preventDefault(); input.current?.blur(); } : undefined}>
        <input ref={input} type="search" name="q" placeholder="작품, 캐릭터, 회차 검색" aria-label="작품, 캐릭터, 회차 검색"
          {...(onSearch ? { value: query, onChange: (e) => onSearch(e.target.value) } : {})} />
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>
        </svg>
        {onSearch && query && <button type="button" aria-label="검색어 지우기" onClick={() => { onSearch(""); input.current?.focus(); }}>
          <svg width="16" height="16" viewBox="0 0 16 16" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M3 3l10 10M3 13L13 3"/></svg>
        </button>}
      </form>
    </div>
  </header>;
}
