import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { refreshHome } from "./weekly-refresh";

const label = "app.tr-story.refresh";

export function prepareAgent(home: string, publish: boolean) {
  mkdirSync(home, { recursive: true, mode: 0o700 });
  const runner = join(home, "collector.mjs");
  const { outputFiles } = buildSync({
    entryPoints: ["scripts/fetch-data.ts"], bundle: true, platform: "node",
    format: "esm", target: "node22", write: false,
  });
  writeFileSync(runner + ".tmp", outputFiles[0].contents, { mode: 0o600 });
  renameSync(runner + ".tmp", runner);
  return {
    Label: label,
    ProgramArguments: [process.execPath, runner, "--weekly", ...(publish ? ["--publish"] : [])],
    RunAtLoad: true,
    // 목요일에 꺼져 있었다면 로그인 또는 다음 날에 보충한다. 완료한 주에는 네트워크 요청도 하지 않는다.
    StartCalendarInterval: { Hour: 10, Minute: 17 },
    ProcessType: "Background",
    Umask: 0o077,
    StandardOutPath: join(home, "refresh.log"),
    StandardErrorPath: join(home, "errors.log"),
  };
}

function install(publish: boolean) {
  if (process.platform !== "darwin" || !process.getuid) throw new Error("macOS 사용자 계정에서 실행하세요.");
  const domain = `gui/${process.getuid()}`;
  const agents = join(homedir(), "Library", "LaunchAgents");
  const plist = join(agents, label + ".plist");
  const config = prepareAgent(refreshHome, publish);
  const xml = execFileSync("/usr/bin/plutil", ["-convert", "xml1", "-o", "-", "-"], { input: JSON.stringify(config) });
  mkdirSync(agents, { recursive: true, mode: 0o700 });
  writeFileSync(plist + ".tmp", xml, { mode: 0o600 });
  if (existsSync(plist) && spawnSync("/bin/launchctl", ["print", domain + "/" + label]).status === 0) {
    execFileSync("/bin/launchctl", ["bootout", domain, plist]);
  }
  renameSync(plist + ".tmp", plist);
  execFileSync("/bin/launchctl", ["bootstrap", domain, plist]);
  execFileSync("/bin/launchctl", ["print", domain + "/" + label]);
  console.log("주간 수집 등록 완료", publish ? "검증 후 GitHub 반영" : "로컬 보관", refreshHome);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.slice(2).some(arg => arg !== "--publish")) throw new Error("지원하는 옵션은 --publish입니다.");
  install(process.argv.includes("--publish"));
}
