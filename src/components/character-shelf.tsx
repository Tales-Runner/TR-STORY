"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";
import { characterGuides, displayName } from "@/lib/character-guides";
import type { getCharacters } from "@/lib/discovery";

type Character = ReturnType<typeof getCharacters>[number];

function Portrait({ character, large = false }: { character: Character; large?: boolean }) {
  const [failed, setFailed] = useState(false);
  const guide = characterGuides[character.name];
  if (failed || !guide) return large ? null : <b aria-hidden="true">{character.name === "닥터헬" ? "Dr." : character.name[0]}</b>;
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img alt="" referrerPolicy="no-referrer"
      src={large ? guide.image : guide.icon}
      loading={large ? "eager" : "lazy"} onError={() => setFailed(true)} />
  );
}

export function CharacterShelf({ choices, selected, go }: {
  choices: Character[];
  selected?: string;
  go: (href: string) => void;
}) {
  const strip = useRef<HTMLUListElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [edges, setEdges] = useState({ left: false, right: true });
  const isHome = !selected;

  useLayoutEffect(() => {
    const list = strip.current;
    if (!list || expanded) return;
    const active = list.querySelector<HTMLAnchorElement>("[aria-current]");
    if (active) {
      const center = active.offsetLeft + active.offsetWidth / 2;
      list.scrollTo({ left: center - list.clientWidth / 2 });
    }
    function checkEdges() {
      if (!list) return;
      const left = list.scrollLeft > 2;
      const right = list.scrollLeft + list.clientWidth < list.scrollWidth - 2;
      setEdges((last) => last.left === left && last.right === right ? last : { left, right });
    }
    const observer = new ResizeObserver(checkEdges);
    observer.observe(list);
    list.addEventListener("scroll", checkEdges);
    return () => {
      observer.disconnect();
      list.removeEventListener("scroll", checkEdges);
    };
  }, [selected, expanded]);

  function scroll(direction: number) {
    const list = strip.current;
    if (list) list.scrollBy({ left: direction * Math.max(120, list.clientWidth - 104) });
  }

  return <section className={isHome ? "collection" : undefined} aria-label="캐릭터 선택">
    <div className="collection-heading">
      {isHome ? <h2>캐릭터별 이야기</h2> : <h1 className="section-title">캐릭터별 이야기</h1>}
      <div className="strip-tools">
        {isHome ? <Link href="/?page=characters" prefetch={false}
          onNavigate={(e) => { e.preventDefault(); go("/?page=characters"); }}>전체 보기</Link>
          : <button type="button" aria-expanded={expanded} aria-controls="characters"
              onClick={() => setExpanded(!expanded)}>{expanded ? "접기" : "모두 펼치기"}</button>}
        {!expanded && <>
          <button className="step" type="button" disabled={!edges.left} aria-label="이전 캐릭터들" onClick={() => scroll(-1)}>‹</button>
          <button className="step" type="button" disabled={!edges.right} aria-label="다음 캐릭터들" onClick={() => scroll(1)}>›</button>
        </>}
      </div>
    </div>
    <ul ref={strip} className="character-picker" id="characters" data-expanded={expanded || undefined}>
      {choices.map((character) => {
        const { name } = character;
        const href = "/?page=characters&character=" + encodeURIComponent(name);
        return <li key={name}>
          <Link href={href} prefetch={false} title={displayName(name)} aria-current={selected === name ? "true" : undefined}
            onNavigate={(event) => {
              event.preventDefault();
              setExpanded(false);
              go(href);
            }}>
            <span><Portrait character={character}/></span>
            {name}
          </Link>
        </li>;
      })}
    </ul>
  </section>;
}

export function CharacterIntro({ character }: { character: Character }) {
  const guide = characterGuides[character.name];
  return <div className="character-intro">
    <Portrait character={character} large />
    <div>
      <h2>{displayName(character.name)}</h2>
      {guide && <>
        <p>{guide.summary}</p>
        <a href={guide.url} target="_blank" rel="noreferrer">공식 캐릭터 소개 <span aria-hidden="true">↗</span></a>
      </>}
    </div>
  </div>;
}
