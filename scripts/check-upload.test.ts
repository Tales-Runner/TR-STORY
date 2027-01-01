import { expect, it, vi } from "vitest";
import { checkUpload } from "./check-upload";
import { checkDeployment } from "./check-deployment";

const file = (name: string) => ({ type: "file", name });
const required = [file("package.json"), file("src/data/stories.json"), file("src/data/data-meta.json"), file("src/data/character-profiles.json")];

it("배포 원본에서 빌드 결과, 캐시, 로컬 환경 설정과 필수 파일 누락을 탐지한다", () => {
  const tree = [{ type: "directory", name: "src", children: required }];
  expect(checkUpload(tree)).toBe(required.length);
  for (const name of ["out/index.html", "tsconfig.tsbuildinfo", ".env.local", ".next/static/x", ".git", ".git/config",
    "sub/.env", "sub/node_modules/foo", "src/data/.refresh-abc/backup.json", ".vercel/project.json", "test.log"]) {
    expect(() => checkUpload([...required, file(name)])).toThrow("제외 대상");
  }
  expect(() => checkUpload([])).toThrow("원본 누락");
  expect(() => checkUpload(required.slice(0, -1))).toThrow("character-profiles.json");
});

const sha = "a".repeat(40);
const gitSource = { type: "github", repoId: 23, ref: "main", sha };
const deployment = { source: "git", projectId: "project", id: "dpl_abc", target: "production", readyState: "READY", gitSource };
const tree = required.map(({ name }) => ({ path: name, type: "blob", mode: "100644" }));
const sources = () => ({
  tree: vi.fn(() => ({ truncated: false, tree })),
  repositoryId: () => 23,
  files: vi.fn(() => required),
});

it("Git 배포는 배포가 가리키는 커밋만 검사한다", () => {
  const api = sources();
  expect(checkDeployment(deployment, "project", api, sha)).toEqual({ source: "GitHub", count: 4, sha });
  expect(api.tree).toHaveBeenCalledWith(sha);
  expect(api.files).not.toHaveBeenCalled();
  expect(() => checkDeployment(deployment, "other", api)).toThrow("프로젝트");
  expect(() => checkDeployment(deployment, "project", api, "b".repeat(40))).toThrow("커밋");
  expect(() => checkDeployment({ ...deployment, readyState: "ERROR" }, "project", api)).toThrow("운영 빌드");
  expect(() => checkDeployment({ ...deployment, gitSource: undefined }, "project", api)).toThrow("저장소");
  expect(() => checkDeployment(deployment, "project", { ...api, repositoryId: () => 7 })).toThrow("저장소");
  expect(api.tree).toHaveBeenCalledTimes(1);
});

it("GitHub 목록이 잘리거나 환경 파일 또는 심볼릭 링크가 들어 있으면 실패한다", () => {
  const api = sources();
  api.tree.mockReturnValueOnce({ truncated: true, tree });
  expect(() => checkDeployment(deployment, "project", api)).toThrow("불완전");
  api.tree.mockReturnValueOnce({ truncated: false, tree: [...tree, { path: ".env", type: "blob", mode: "100644" }] });
  expect(() => checkDeployment(deployment, "project", api)).toThrow("제외 대상");
  api.tree.mockReturnValueOnce({ truncated: false, tree: [...tree, { path: "link", type: "blob", mode: "120000" }] });
  expect(() => checkDeployment(deployment, "project", api)).toThrow("Git 항목");
});

it("직접 업로드한 배포에서는 Vercel 원본만 신뢰하고 조회 실패를 숨기지 않는다", () => {
  const api = sources();
  const cli = { ...deployment, source: "cli" };
  expect(checkDeployment(cli, "project", api)).toEqual({ source: "Vercel", count: 4 });
  expect(api.files).toHaveBeenCalledWith(cli.id);
  api.files.mockImplementation(() => { throw new Error("404"); });
  expect(() => checkDeployment(cli, "project", api)).toThrow("404");
  expect(api.tree).not.toHaveBeenCalled();
});
