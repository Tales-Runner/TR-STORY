"use client";

import Link from "next/link";
import { useState } from "react";
import { characterGuides, displayName } from "@/lib/character-guides";
import { homeQuery, type HomeFilters } from "@/lib/list-navigation";
import type { getCharacters } from "@/lib/discovery";

type Character = ReturnType<typeof getCharacters>[number];

function Portrait({ name, large = false }: { name: string; large?: boolean }) {
  const [failed, setFailed] = useState(false);
  const portrait = characterGuides[name]?.portrait;
  if (failed || !portrait) return null;
  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img alt="" referrerPolicy="no-referrer"
      src={large ? portrait.image : portrait.icon}
      loading={large ? "eager" : "lazy"} onError={() => setFailed(true)} />
  );
}

export function CharacterShelf({ choices, selected, filters, onSelect }: {
  choices: Character[];
  selected: string;
  filters: HomeFilters;
  onSelect: (name: string) => void;
}) {
  const playable = choices.filter(({ name }) => !characterGuides[name]?.npcGroup);
  const groups = new Map<string, Character[]>();
  for (const person of choices) {
    const group = characterGuides[person.name]?.npcGroup;
    if (!group) continue;
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group)!.push(person);
  }

  function option({ name }: Character) {
    const guide = characterGuides[name];
    return <li key={name}>
      <Link href={"/" + homeQuery({ ...filters, character: name })} prefetch={false}
        aria-label={displayName(name)} aria-current={selected === name ? "true" : undefined}
        onNavigate={(event) => {
          event.preventDefault();
          onSelect(name);
        }}>
        {guide?.portrait && <span><Portrait name={name} /></span>}
        {displayName(name)}
      </Link>
    </li>;
  }

  return <section className="character-browser" aria-label="캐릭터 선택">
    {playable.length > 0 && <ul className="character-picker" aria-label="캐릭터 발매순">
      {playable.map(option)}
    </ul>}
    {groups.size > 0 && <section className="npc-index">
      <h2>NPC</h2>
      {Array.from(groups, ([group, people]) => <div key={group}>
        <h3>{group}</h3>
        <ul aria-label={group}>{people.map(option)}</ul>
      </div>)}
    </section>}
  </section>;
}

function CharacterName({ name, text = displayName(name) }: { name: string; text?: string }) {
  const href = characterGuides[name]?.officialUrl;
  if (!href) return text;

  const label = text + " 공식 소개 (새 탭)";
  return <a href={href} target="_blank" rel="noopener noreferrer" title={label} aria-label={label}>{text}</a>;
}

export function CharacterIntro({ character }: { character: Character }) {
  const guide = characterGuides[character.name];
  const profile = guide?.profile;
  const name = displayName(character.name);
  return <div className="character-intro">
    <Portrait key={character.name} name={character.name} large />
    <div className="character-bio">
      <div className="character-name">
        <h2 aria-label={name}><CharacterName name={character.name} /></h2>
        <span>{guide?.catchPhrase ?? guide?.npcGroup}</span>
      </div>
      {guide && <p>{guide.summary.map((part) => typeof part === "string" ? part :
        <CharacterName key={part.character} name={part.character} text={part.text} />
      )}</p>}
    </div>
    {profile && <dl className="character-facts" aria-label={name + " 프로필"}>
      {profile.role && profile.role !== guide.catchPhrase &&
        <div className="character-role"><dt>직업</dt><dd>{profile.role}</dd></div>}
      {profile.age && <div><dt>나이</dt><dd>{profile.age}</dd></div>}
      <div><dt>생일</dt><dd>{profile.birthday}</dd></div>
      {profile.height && <div><dt>키</dt><dd>{profile.height}</dd></div>}
      {profile.weight && <div><dt>몸무게</dt><dd>{profile.weight}</dd></div>}
      <div><dt>MBTI</dt><dd>{profile.mbti}</dd></div>
      {profile.bloodType && <div><dt>혈액형</dt><dd>{profile.bloodType}</dd></div>}
    </dl>}
  </div>;
}
