import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

export interface Entry {
  type: string;
  name: string;
  children?: Entry[];
}

export function checkUpload(tree: Entry[]) {
  const files = new Set<string>();
  function collect(items: Entry[], prefix: string) {
    for (const item of items) {
      if (!item?.name || item.name.split("/").some(part => !part || part === "." || part === "..")) {
        throw new Error("배포 파일 경로가 올바르지 않습니다.");
      }
      const path = prefix + item.name;
      if (item.type === "directory" && Array.isArray(item.children)) collect(item.children, path + "/");
      else if (item.type === "file") files.add(path);
      else throw new Error(`배포 목록에서 확인할 수 없는 항목 ${path}`);
    }
  }
  // Vercel의 files 응답은 실제 프로젝트를 가상 src 디렉터리로 감싼다.
  if (!Array.isArray(tree)) throw new Error("Vercel 원본 목록이 아닙니다.");
  collect(tree.length === 1 && tree[0]?.type === "directory" && tree[0].name === "src" ? tree[0].children ?? [] : tree, "");
  const excluded = [...files].filter((path) =>
    /^(?:out|coverage|build|dist|output|playwright-report|test-results)\//.test(path) ||
    /(?:^|\/)(?:\.env|\.refresh-|(?:\.git|\.vercel|\.next|node_modules|\.turbo|\.cache|\.playwright-cli)(?:\/|$))|\.(?:tsbuildinfo|log)$/.test(path));
  if (excluded.length) throw new Error(`배포 제외 대상 ${excluded.length}개 포함. 첫 경로 ${excluded[0]}`);
  for (const path of ["package.json", "src/data/stories.json", "src/data/data-meta.json", "src/data/character-profiles.json"]) {
    if (!files.has(path)) throw new Error(`배포 원본 누락: ${path}`);
  }
  return files.size;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const input = readFileSync(0, "utf8").trim();
  if (!input) throw new Error("파일 목록이 비어 있습니다. Git 연동 배포는 npm run check:deployment로 확인하세요.");
  const count = checkUpload(JSON.parse(input));
  console.log(`배포 원본 ${count}개, 제외 대상 0개`);
}
