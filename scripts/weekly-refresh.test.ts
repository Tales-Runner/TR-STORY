import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkSnapshot } from "./fetch-data";
import { isCurrentRefresh } from "./refresh-window.mjs";
import { runWeekly } from "./weekly-refresh";
import { prepareAgent } from "./install-refresh";

it("주간 기준은 한국 시간 목요일 10:17이며 연도가 바뀌어도 동일하다", () => {
  const slot = Date.parse("2026-12-31T10:17:00+09:00");
  const week = 7 * 24 * 3600 * 1000;
  const iso = (time: number) => new Date(time).toISOString();
  expect(isCurrentRefresh(iso(slot - 1), slot)).toBe(false);
  expect(isCurrentRefresh(iso(slot), slot)).toBe(true);
  expect(isCurrentRefresh(iso(slot), slot + week - 1)).toBe(true);
  expect(isCurrentRefresh(iso(slot), slot + week)).toBe(false);
  expect(isCurrentRefresh(iso(slot + 1), slot)).toBe(false);
  expect(isCurrentRefresh("invalid", slot)).toBe(false);
});

const git = (cwd: string, ...args: string[]) =>
  execFileSync("git", args, { cwd, encoding: "utf8" }).trim();

describe("주간 수집", () => {
  const folders: string[] = [];
  afterEach(() => {
    for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  function setup() {
    // 실제 원격이나 사용자 Git 설정을 사용하지 않는다.
    vi.stubEnv("GIT_CONFIG_GLOBAL", "/dev/null");
    vi.stubEnv("GIT_CONFIG_NOSYSTEM", "1");
    for (const role of ["AUTHOR", "COMMITTER"]) {
      vi.stubEnv(`GIT_${role}_NAME`, "Test");
      vi.stubEnv(`GIT_${role}_EMAIL`, "test@example.invalid");
    }
    const root = mkdtempSync(join(tmpdir(), "tr-weekly-test-"));
    folders.push(root);
    const home = join(root, "collector");
    const repository = join(root, "remote.git");
    const seed = join(root, "seed");
    const data = join(seed, "src/data");
    mkdirSync(data, { recursive: true });
    const [story] = JSON.parse(readFileSync("src/data/stories.json", "utf8"));
    const save = (dir: string, updatedAt: string, subject: string) => {
      writeFileSync(join(dir, "stories.json"), JSON.stringify([{ ...story, subject }]));
      writeFileSync(join(dir, "data-meta.json"), JSON.stringify({ updatedAt, totalCount: 1, latestOpenDt: story.openDt }));
    };
    save(data, new Date(0).toISOString(), "처음");
    git(seed, "init", "-q", "-b", "main");
    git(seed, "add", "src/data");
    git(seed, "commit", "-qm", "초기 데이터");
    git(root, "clone", "-q", "--bare", seed, repository);
    const original = git(repository, "rev-parse", "main");
    const collect = vi.fn(async (dir: string) => save(dir, new Date().toISOString(), "변경"));
    const notify = vi.fn();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const options = { home, repository, collect, notify, check: checkSnapshot, publish: true };
    return { root, seed, original, options };
  }

  it("두 JSON만 전송하고 한 주 안에 다시 실행해도 중복 수집하지 않는다", async () => {
    const { options, original } = setup();
    const { home, repository, collect } = options;
    const save = collect.getMockImplementation()!;
    collect.mockImplementationOnce(async dir => {
      await save(dir);
      writeFileSync(join(dir, "local.txt"), "개인 파일");
      git(dir, "add", "local.txt");
    });
    await runWeekly(options);
    expect(git(repository, "diff", "--name-only", original, "main").split("\n"))
      .toEqual(["src/data/data-meta.json", "src/data/stories.json"]);
    await runWeekly(options);
    await runWeekly({ ...options, home: join(home, "new-install") });
    expect(collect).toHaveBeenCalledTimes(1);
    expect(options.notify).not.toHaveBeenCalled();
  });

  it("로컬 보관 모드는 검증된 사본만 남기고 원격은 그대로 둔다", async () => {
    const { options, original } = setup();
    await runWeekly({ ...options, publish: false });
    const [folder] = readdirSync(options.home).filter(name => name.startsWith("snapshot-"));
    expect(checkSnapshot(join(options.home, folder)).totalCount).toBe(1);
    expect(git(options.repository, "rev-parse", "main")).toBe(original);
    expect(existsSync(join(options.home, "published.txt"))).toBe(false);
  });

  it("검증에 실패하면 알림을 보내고 다음 실행에서 재시도한다", async () => {
    const { options, original } = setup();
    options.collect.mockImplementationOnce(async dir => writeFileSync(join(dir, "stories.json"), "[]"));
    await expect(runWeekly(options)).rejects.toThrow("빈 스냅샷");
    expect(options.notify).toHaveBeenCalledTimes(1);
    expect(git(options.repository, "rev-parse", "main")).toBe(original);
    await runWeekly(options);
    expect(options.collect).toHaveBeenCalledTimes(2);
  });

  it("수집 도중 main이 변경되면 사용자 커밋을 보존하고 실패를 알린다", async () => {
    const { options, seed } = setup();
    const save = options.collect.getMockImplementation()!;
    options.collect.mockImplementationOnce(async dir => {
      await save(dir);
      git(seed, "commit", "--allow-empty", "-qm", "사용자 커밋");
      git(seed, "push", "-q", options.repository, "main");
    });
    await expect(runWeekly(options)).rejects.toThrow();
    expect(git(options.repository, "rev-parse", "main")).toBe(git(seed, "rev-parse", "main"));
    expect(options.notify).toHaveBeenCalledTimes(1);
    expect(existsSync(join(options.home, "published.txt"))).toBe(false);
  });

  it("설치용 수집기는 외부 디스크와 프로젝트 의존성 없이 완료한 주를 건너뛴다", () => {
    const { root } = setup();
    const home = join(root, "Library/Application Support/TR-STORY/Refresh");
    const agent = prepareAgent(home, false);
    const [node, ...args] = agent.ProgramArguments;
    expect(args).not.toContain("--publish");
    writeFileSync(join(home, "local.txt"), new Date().toISOString());
    execFileSync(node, args, { cwd: root, env: { HOME: root, PATH: root, NODE_ENV: "test" } });
    expect(prepareAgent(home, true).ProgramArguments).toContain("--publish");
  });
});
