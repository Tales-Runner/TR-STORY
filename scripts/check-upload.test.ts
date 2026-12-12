import { expect, it } from "vitest";
import { checkUpload } from "./check-upload";

const file = (name: string) => ({ type: "file", name });
const required = [file("package.json"), file("src/data/stories.json"), file("src/data/data-meta.json")];

it("배포 원본에서 빌드 결과, 캐시, 로컬 환경 설정과 필수 파일 누락을 탐지한다", () => {
  const tree = [{ type: "directory", name: "src", children: required }];
  expect(checkUpload(tree)).toBe(3);
  for (const name of ["out/index.html", "tsconfig.tsbuildinfo", ".env.local", ".next/static/x"]) {
    expect(() => checkUpload([...required, file(name)])).toThrow("제외 대상");
  }
  expect(() => checkUpload([])).toThrow("원본 누락");
});
