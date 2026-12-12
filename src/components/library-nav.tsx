"use client";

import Link from "next/link";
import { useRef } from "react";

const destinations = [
  ["home", "홈", "/"],
  ["stories", "스토리", "/?page=stories"],
  ["characters", "캐릭터", "/?page=characters"],
  ["records", "내 서재", "/me/"],
] as const;
export type LibraryPage = typeof destinations[number][0];

export function LibraryNav({ current, onSelect, query = "", onSearch }: {
  current: LibraryPage;
  onSelect?: (href: string) => void;
  query?: string;
  onSearch?: (query: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const go = (href: string) => onSelect ? (e: { preventDefault(): void }) => {
    e.preventDefault();
    onSelect(href);
  } : undefined;

  return <header className="shelf-header">
    <div className="shelf-bar">
      <Link className="shelf-brand" href="/" onNavigate={go("/")}>
        <svg viewBox="0 0 33 26" width="31" height="25" fill="currentColor" aria-hidden="true">
          <path d="M1 2c7 0 12 2 15 6l-2 15C11 19 9 18 5 17l-1-4 6 1C4 11 3 8 1 2Z"/>
          <path d="M32 1C26 2 21 4 18 8l-2 15c3-3 6-5 10-6l2-5-7 3c6-4 9-7 11-14Z"/>
        </svg>
        테런 스토리
      </Link>
      <nav className="shelf-tools" aria-label="주요 탐색">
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
