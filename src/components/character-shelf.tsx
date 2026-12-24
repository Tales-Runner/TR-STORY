"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { characterGuides, displayName, type CharacterGuide } from "@/lib/character-guides";

function Portrait({ person, large = false }: { person: CharacterGuide; large?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (!person.portrait) return null;
  if (failed) return large && person.portrait.image !== person.portrait.icon ? <Portrait person={person} /> : null;
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img alt="" referrerPolicy="no-referrer"
      src={large ? person.portrait.image : person.portrait.icon}
      loading={large ? "eager" : "lazy"} onError={() => setFailed(true)} />
  );
}

function CharacterName({ name, text = displayName(name) }: { name: string; text?: string }) {
  const href = characterGuides[name]?.officialUrl;
  if (!href) return text;

  const label = text + " 공식 소개 (새 탭)";
  return <a href={href} target="_blank" rel="noopener noreferrer" title={label} aria-label={label}>{text}</a>;
}

function CharacterIntro({ person }: { person: CharacterGuide }) {
  const { profile, label, catchPhrase, npcGroup } = person;
  return <article className="character-stage" aria-label={label + " 프로필"}>
    {npcGroup && person.portrait && <div className="npc-art"><Portrait person={person} large /></div>}
    {!npcGroup && person.portrait && <div className="runner-art">
      <div className="runner-backdrop"><Portrait person={person} /></div>
      <div className="runner-figure"><Portrait person={person} large /></div>
    </div>}
    <div className="character-copy">
      <div className="character-name">
        <span>{catchPhrase ?? npcGroup}</span>
        <h2 aria-label={label}><CharacterName name={person.name} /></h2>
      </div>
      <p>{person.summary.map((part, index) => typeof part === "string" ? part :
        <CharacterName key={index} name={part.character} text={part.text} />
      )}</p>
    </div>
    {profile && <dl className="character-facts" aria-label={label + " 기본 정보"}>
      {profile.role && profile.role !== catchPhrase &&
        <div className="wide"><dt>직업</dt><dd>{profile.role}</dd></div>}
      {profile.age && <div className={profile.age.length > 6 ? "wide" : undefined}><dt>나이</dt><dd>{profile.age}</dd></div>}
      <div><dt>생일</dt><dd>{profile.birthday}</dd></div>
      {profile.height && <div><dt>키</dt><dd>{profile.height}</dd></div>}
      {profile.weight && <div><dt>몸무게</dt><dd>{profile.weight}</dd></div>}
      <div><dt>MBTI</dt><dd>{profile.mbti}</dd></div>
      {profile.bloodType && <div><dt>혈액형</dt><dd>{profile.bloodType}</dd></div>}
    </dl>}
  </article>;
}

type SelectionProps = {
  choices: CharacterGuide[];
  selected: CharacterGuide;
  onSelect: (name: string) => void;
};

export function CharacterShelf({ choices, selected, onSelect }: SelectionProps) {
  const runners = choices.filter(({ npcGroup }) => !npcGroup);
  const npcs = choices.filter(({ npcGroup }) => npcGroup);
  const npc = !!selected.npcGroup;
  const people = npc ? npcs : runners;
  const previousGroup = useRef<string | undefined>(undefined);
  const grid = useRef<HTMLDivElement>(null);

  // 직접 선택할 때는 스크롤을 건드리지 않고, 첫 진입이나 열 배치가 바뀔 때만 맞춘다.
  useLayoutEffect(() => {
    const root = grid.current;
    if (!root) return;
    const reveal = () => {
      if (document.activeElement instanceof HTMLInputElement) return;
      const active = root.querySelector('[aria-checked="true"]');
      active?.scrollIntoView({ block: "nearest", behavior: "instant" });
    };
    const observer = new ResizeObserver(reveal);
    observer.observe(root);
    return () => observer.disconnect();
  }, [choices, npc]);

  function switchGroup() {
    const next = npc ? runners : npcs;
    const target = next.find(({ name }) => name === previousGroup.current) ?? next[0];
    previousGroup.current = selected.name;
    onSelect(target.name);
  }

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const root = event.currentTarget;
    const index = people.indexOf(selected);
    const cols = Number(getComputedStyle(root).getPropertyValue("--columns"));
    const last = people.length - 1;
    let next;
    switch (event.key) {
      case "ArrowRight": next = index === last ? 0 : index + 1; break;
      case "ArrowLeft": next = index === 0 ? last : index - 1; break;
      case "ArrowDown": next = index + cols > last ? index % cols : index + cols; break;
      case "ArrowUp": next = index < cols ? index + Math.floor((last - index) / cols) * cols : index - cols; break;
      case "Home": next = 0; break;
      case "End": next = last; break;
      default: return;
    }
    event.preventDefault();
    if (next === index) return;
    const target = root.querySelectorAll("button")[next];
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "nearest", behavior: "instant" });
    onSelect(people[next].name);
  }

  return <section className="character-browser" data-npc={npc || undefined} aria-label="캐릭터 선택">
    <div className="character-preview">
      <CharacterIntro key={selected.name} person={selected} />
      <div className="character-groups" role="group" aria-label="캐릭터 분류">
        {runners.length > 0 && <button type="button" aria-pressed={!npc} onClick={npc ? switchGroup : undefined}>
          런너 <span>{runners.length}</span>
        </button>}
        {npcs.length > 0 && <button type="button" aria-pressed={npc} onClick={npc ? undefined : switchGroup}>
          NPC <span>{npcs.length}</span>
        </button>}
      </div>
    </div>
    <div ref={grid} className="character-grid" role="radiogroup" aria-label={npc ? "NPC 선택" : "런너 선택"}
      onKeyDown={navigate}>
      {people.map((person) => {
        const active = person === selected;
        return <button type="button" key={person.name} role="radio" aria-checked={active}
          aria-label={person.label} tabIndex={active ? 0 : -1}
          onClick={() => { if (!active) onSelect(person.name); }}>
          {person.portrait && <span className="runner-face"><Portrait person={person} /></span>}
          <span className="character-tag">{person.label}</span>
        </button>;
      })}
    </div>
  </section>;
}
