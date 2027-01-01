import { execFileSync, spawnSync } from "node:child_process";
import {
  copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  renameSync, rmSync, writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { isCurrentRefresh } from "./refresh-window.mjs";

const remote = "https://github.com/Tales-Runner/TR-STORY.git";
const files = ["src/data/stories.json", "src/data/data-meta.json"];
export const refreshHome = join(homedir(), "Library", "Application Support", "TR-STORY", "Refresh");

function notifyFailure() {
  const message = 'display notification "기존 데이터를 유지했습니다. 수집 기록을 확인해 주세요." with title "테런 스토리 갱신 실패"';
  const result = spawnSync("/usr/bin/osascript", ["-e", message], { timeout: 10_000 });
  if (result.status !== 0) console.error("macOS 알림을 전송하지 못했습니다.");
}

interface Options {
  collect: (dir: string) => Promise<void>;
  check: (dir: string) => { updatedAt: string };
  publish: boolean;
  home?: string;
  repository?: string;
  notify?: () => void;
}

// 설치할 때 묶어 둔 수집기만 실행한다. 원격에서 받은 코드를 실행하거나 사용자 작업 폴더를 바꾸지 않는다.
export async function runWeekly({
  collect, check, publish, home = refreshHome, repository = remote, notify = notifyFailure,
}: Options) {
  const last = join(home, publish ? "published.txt" : "local.txt");
  let work: string | undefined;
  try {
    mkdirSync(home, { recursive: true, mode: 0o700 });
    if (existsSync(last) && isCurrentRefresh(readFileSync(last, "utf8").trim())) return;
    work = mkdtempSync(join(tmpdir(), "tr-story-weekly-"));
    const checkout = join(work, "source");
    const git = (...args: string[]) => execFileSync("git", args, {
      cwd: work, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
      timeout: 90_000, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
    });
    git("clone", "--quiet", "--depth=1", "--branch=main", "--single-branch", "--no-tags", repository, checkout);
    for (const name of ["src", "src/data", ...files]) {
      if (lstatSync(join(checkout, name)).isSymbolicLink()) throw new Error("데이터 경로에 심볼릭 링크가 있습니다.");
    }
    const dir = join(checkout, "src/data");
    let { updatedAt } = check(dir);
    if (!isCurrentRefresh(updatedAt)) {
      await collect(dir);
      updatedAt = check(dir).updatedAt;
      if (!isCurrentRefresh(updatedAt)) throw new Error("전체 수집 시각을 검증하지 못했습니다.");
      if (publish) {
        git("-C", checkout, "commit", "--only", "-m", "공식 회차 데이터와 전체 확인 시각 갱신", "--", ...files);
        // 수집하는 동안 main에 다른 커밋이 올라오면 일반 푸시가 거절된다.
        git("-C", checkout, "push", "origin", "HEAD:refs/heads/main");
      }
    }
    if (!publish) {
      const dir = mkdtempSync(join(home, "snapshot-"));
      for (const name of files) copyFileSync(join(checkout, name), join(dir, name.split("/").at(-1)!));
      check(dir);
    }
    writeFileSync(last + ".tmp", updatedAt, { mode: 0o600 });
    renameSync(last + ".tmp", last);
    console.log(publish ? "GitHub 수집 시각 확인 완료" : "로컬 수집본 보관 완료", updatedAt);
  } catch (error) {
    console.error(new Date().toISOString(), "주간 갱신 실패", error instanceof Error ? error.message : error);
    notify();
    throw error;
  } finally {
    if (work) rmSync(work, { recursive: true, force: true });
  }
}
