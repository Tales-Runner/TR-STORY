import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { checkUpload, type Entry } from "./check-upload";

const repository = "Tales-Runner/TR-STORY";

interface Deployment {
  id: string;
  projectId: string;
  readyState: string;
  target: string;
  source: string;
  gitSource?: { type: string; sha: string; repoId: number; ref: string };
}

interface Sources {
  files: (id: string) => Entry[];
  repositoryId: () => number;
  tree: (sha: string) => { truncated: boolean; tree: { path: string; type: string; mode: string }[] };
}

export function checkDeployment(deployment: Deployment, projectId: string, sources: Sources, expectedSha?: string) {
  if (!projectId || deployment.projectId !== projectId || !/^dpl_[a-zA-Z0-9]+$/.test(deployment.id)) {
    throw new Error("연결된 Vercel 프로젝트의 배포가 아닙니다.");
  }
  if (deployment.target !== "production" || deployment.readyState !== "READY") {
    throw new Error("운영 빌드가 준비되지 않았습니다.");
  }

  // Git 연동은 Vercel 업로드 트리가 없을 수 있다. 배포 시점의 커밋으로 고정한다.
  if (deployment.source === "git") {
    const git = deployment.gitSource;
    if (git?.type !== "github" || !Number.isSafeInteger(git.repoId) || git.repoId !== sources.repositoryId()) {
      throw new Error("배포에 사용된 GitHub 저장소가 일치하지 않습니다.");
    }
    if (git.ref !== "main" || !/^[a-f0-9]{40}$/.test(git.sha) || (expectedSha && git.sha !== expectedSha)) {
      throw new Error("운영 브랜치 또는 배포 커밋이 일치하지 않습니다.");
    }
    const { truncated, tree } = sources.tree(git.sha);
    if (truncated !== false || !Array.isArray(tree)) throw new Error("GitHub 파일 목록이 불완전합니다.");
    const files = tree.filter(item => item.type !== "tree").map(item => {
      if (item.type !== "blob" || !["100644", "100755"].includes(item.mode)) {
        throw new Error(`확인할 수 없는 Git 항목 ${item.path}`);
      }
      return { name: item.path, type: "file" };
    });
    return { source: "GitHub", sha: git.sha, count: checkUpload(files) };
  }

  if (expectedSha) throw new Error("직접 업로드한 파일은 Git 커밋과 대조할 수 없습니다.");
  return { source: "Vercel", count: checkUpload(sources.files(deployment.id)) };
}

function api(command: string, path: string) {
  const output = execFileSync(command, ["api", path], {
    timeout: 30_000, maxBuffer: 8 * 1024 * 1024, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"],
  });
  return JSON.parse(output);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [target = "tr-story.vercel.app", expectedSha] = process.argv.slice(2);
    const { projectId } = JSON.parse(readFileSync(".vercel/project.json", "utf8"));
    const vercel = process.env.VERCEL_BIN || "vercel";
    const deployment = api(vercel, `/v13/deployments/${encodeURIComponent(target)}`);
    const result = checkDeployment(deployment, projectId, {
      files: id => api(vercel, `/v6/deployments/${id}/files`),
      repositoryId: () => api("gh", `repos/${repository}`).id,
      tree: sha => api("gh", `repos/${repository}/git/trees/${sha}?recursive=1`),
    }, expectedSha);
    console.log(`${result.source} ${result.sha ?? deployment.id} 원본 ${result.count}개, 제외 대상 0개`);
  } catch (error) {
    console.error("배포 원본 검사 실패", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
