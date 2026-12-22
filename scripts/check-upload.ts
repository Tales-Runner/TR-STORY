import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

interface Entry {
  type: string;
  name: string;
  children?: Entry[];
}

export function checkUpload(tree: Entry[]) {
  const files = new Set<string>();
  function collect(items: Entry[], prefix: string) {
    for (const item of items) {
      const path = prefix + item.name;
      if (item.type === "directory") collect(item.children ?? [], path + "/");
      else files.add(path);
    }
  }
  // Vercel의 files 응답은 실제 프로젝트를 가상 src 디렉터리로 감싼다.
  if (!Array.isArray(tree)) throw new Error("Vercel 원본 목록이 아닙니다.");
  collect(tree.length === 1 && tree[0].name === "src" ? tree[0].children ?? [] : tree, "");
  const excluded = [...files].filter((path) =>
    /^(?:out|\.next|node_modules|\.vercel|coverage|build|dist|output)\//.test(path) ||
    /(?:^|\/)\.env|(?:^|\/)\.git(?:\/|$)|\.tsbuildinfo$/.test(path));
  if (excluded.length) throw new Error(`배포 제외 대상 ${excluded.length}개 포함. 첫 경로 ${excluded[0]}`);
  for (const path of ["package.json", "src/data/stories.json", "src/data/data-meta.json", "src/data/character-profiles.json"]) {
    if (!files.has(path)) throw new Error(`배포 원본 누락: ${path}`);
  }
  return files.size;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const count = checkUpload(JSON.parse(readFileSync(0, "utf8")));
  console.log(`배포 원본 ${count}개, 제외 대상 0개`);
}
