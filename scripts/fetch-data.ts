/**
 * npm run fetch-data 로 공식 목록과 전체 상세를 검증한 뒤 스냅샷을 교체한다.
 * 배포 빌드에서는 저장소에 기록한 스냅샷만 읽는다.
 */

import {
  copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync,
  renameSync, rmSync, unlinkSync, writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { StoryImage } from "../src/lib/types";
import { fillDimensions, hasDimensions } from "./panel-dimensions";
import { runWeekly } from "./weekly-refresh";
import { isSafeImageUrl, youtubeId } from "../src/lib/format";

const API_BASE = "https://tr.rhaon.co.kr/webb";
// 공식 페이지의 요청과 일관된 UA·Referer·Accept-Language 를 보낸다.
//
// ⚠️ Origin 헤더는 절대 보내지 않는다 — 이 API 는 Origin 이 붙은 요청을
//    "Invalid CORS request" 로 403 처리한다(브라우저 XHR 이 아니라 서버-투-
//    서버 호출을 상정한 듯). Origin 을 빼면 Referer 만으로도, 아예 헤더가
//    없어도 로컬에서 200 이 떨어진다. 단 2026-09-09 GitHub Actions 는
//    Origin 제거 후에도 403 이었으므로 모든 403 을 CORS 로 단정하지 않는다.
//    HTTP 오류 본문을 남겨 CORS 오류와 실행 환경의 접근 제한을 구분한다.
const UPSTREAM_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const UPSTREAM_REFERER = "https://tr.game.onstove.com/";
const DELAY_MS = 300;
const RETRIES = 2;
const REQUEST_TIMEOUT_MS = 20_000;
class AccessDenied extends Error {}

interface Envelope<T> {
  resCd: string;
  rspMsg: string;
  result: T;
}

interface UpstreamListYear {
  openYear: string;
  itemList: Array<{
    id: number;
    subject: string;
    category: number;
    categoryName: string | null;
    openYearType: string | null;
    openDt: string;
    hashTagSubject: string;
    thumbnail: string;
  }>;
}

interface UpstreamListResponse {
  list: UpstreamListYear[];
  totalCount: number;
}

interface UpstreamDetailItem {
  itemId: number;
  id: number;
  // 영상(category 2) 패널은 imageUrl·viewOrder 가 null 이고 movieUrl 만 있다.
  viewOrder: number | null;
  movieUrl: string | null;
  imageUrl: string | null;
  comments: string;
}

interface UpstreamDetailResponse {
  info: {
    subject: string;
    openDt: string;
    hashTagSubject: string;
    itemList: UpstreamDetailItem[];
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function upstream<T>(path: string, attempt = 0): Promise<T | null> {
  const url = `${API_BASE}${path}`;
  try {
    if (attempt > 0) {
      console.log(`  ↻ retry ${attempt} ${path}`);
      await sleep(1000 * attempt);
    }
    const res = await fetch(url, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: {
        "User-Agent": UPSTREAM_USER_AGENT,
        Accept: "application/json, text/plain, */*",
        "Accept-Language": "ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7",
        Referer: UPSTREAM_REFERER,
        // NOTE: Origin 은 의도적으로 생략 — 붙이면 403. 상단 주석 참고.
      },
    });
    if (!res.ok) {
      const reason = (await res.text()).replace(/\s+/g, " ").slice(0, 200);
      if (res.status === 401 || res.status === 403) {
        const cause = /WAF Block Page/i.test(reason) ? "웹 방화벽 차단" : "접근 거부";
        throw new AccessDenied(`공식 API ${path} HTTP ${res.status} ${cause}. 기존 데이터와 확인 시각을 보존합니다.`);
      }
      console.warn(`  ⚠ ${res.status} ${res.statusText} ${path}: ${reason}`);
      if (attempt < RETRIES) return upstream<T>(path, attempt + 1);
      return null;
    }
    const json = (await res.json()) as Envelope<T>;
    if (json.resCd !== "0000") {
      console.warn(`  ⚠ API error ${json.resCd} ${json.rspMsg} ${path}`);
      if (attempt < RETRIES) return upstream<T>(path, attempt + 1);
      return null;
    }
    return json.result;
  } catch (err) {
    if (err instanceof AccessDenied) throw err;
    console.warn(`  ⚠ fetch error: ${err}`);
    if (attempt < RETRIES) return upstream<T>(path, attempt + 1);
    return null;
  }
}

interface OutputStory {
  id: number;
  subject: string;
  category: number;
  openDt: string;
  openYear: string;
  hashTagSubject: string;
  thumbnail: string;
  // 영상 패널은 imageUrl·viewOrder 가 null (movieUrl 만 존재).
  images: StoryImage[];
}

// ── 런타임 스키마 검증 ──────────────────────────────────────────────
// 수집과 배포 시 뷰어가 실제로 사용할 수 있는 데이터만 통과시킨다.
class SchemaError extends Error {}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function validateItem(it: UpstreamListYear["itemList"][number] | OutputStory, ids: Set<number>) {
  if (
    !Number.isSafeInteger(it.id) || it.id < 1 ||
    !isNonEmptyString(it.subject) ||
    (it.category !== 1 && it.category !== 2) ||
    !isNonEmptyString(it.openDt) || !/^\d{8}$/.test(it.openDt) ||
    !isNonEmptyString(it.thumbnail) || !isSafeImageUrl(it.thumbnail) ||
    typeof it.hashTagSubject !== "string"
  ) {
    throw new SchemaError(
      `list item 형태 이상: ${JSON.stringify(it).slice(0, 160)}`
    );
  }
  if (ids.has(it.id)) throw new SchemaError(`중복 story id: ${it.id}`);
  ids.add(it.id);
}

export function validateListResponse(
  res: UpstreamListResponse
): asserts res is UpstreamListResponse {
  if (!res || !Array.isArray(res.list)) {
    throw new SchemaError("list 응답에 result.list 배열이 없음");
  }
  // totalCount는 회차 수가 아니라 연도 그룹 수다.
  if (res.totalCount !== res.list.length) {
    throw new SchemaError("연도 그룹 수 불일치");
  }
  const ids = new Set<number>();
  for (const g of res.list) {
    if (!isNonEmptyString(g.openYear) || !Array.isArray(g.itemList)) {
      throw new SchemaError(
        `연도 그룹 형태 이상: ${JSON.stringify(g).slice(0, 120)}`
      );
    }
    for (const it of g.itemList) {
      validateItem(it, ids);
    }
  }
  if (ids.size === 0) throw new SchemaError("빈 목록 — 기존 스냅샷을 보존합니다.");
}

// 상세 수집 실패를 빈 패널로 저장하면 기존 회차가 사라지고 갱신 시각만
// 최신으로 보이게 된다. 전체 상세가 검증된 경우에만 스냅샷을 교체한다.
export function validateDetail(
  res: UpstreamDetailResponse,
  id: number
): UpstreamDetailResponse {
  if (!res || !res.info || !Array.isArray(res.info.itemList)) {
    throw new SchemaError(`detail(${id}) result.info.itemList 없음`);
  }
  validatePanels(res.info.itemList, id);
  return res;
}

type Panel = OutputStory["images"][number];

function validatePanels(panels: Panel[], id: number, category?: number) {
  if (!Array.isArray(panels) || panels.length === 0) {
    throw new SchemaError(`detail(${id}) 빈 패널 — 기존 스냅샷을 보존합니다.`);
  }
  // 각 패널은 imageUrl(웹툰) 또는 movieUrl(영상) 중 하나는 반드시 렌더 가능
  // 해야 한다. 영상 패널은 imageUrl·viewOrder 가 null 이므로 그건 허용하되,
  // 둘 다 없는 패널은 계약 위반으로 던진다.
  const orders: number[] = [];
  for (const it of panels) {
    const hasImage = isNonEmptyString(it.imageUrl);
    const hasMovie = isNonEmptyString(it.movieUrl);
    if (!hasImage && !hasMovie) {
      throw new SchemaError(
        `detail(${id}) 패널에 imageUrl·movieUrl 이 모두 없음: ${JSON.stringify(it).slice(0, 160)}`
      );
    }
    if (
      !(it.imageUrl === null || typeof it.imageUrl === "string") ||
      !(it.movieUrl === null || typeof it.movieUrl === "string") ||
      (hasImage && hasMovie) || (category === 1 && !hasImage) || (category === 2 && !hasMovie) ||
      (hasImage ? !Number.isSafeInteger(it.viewOrder) : it.viewOrder !== null)
    ) {
      throw new SchemaError(`detail(${id}) 패널 필드 형태 이상`);
    }
    if (hasImage && !isSafeImageUrl(it.imageUrl)) {
      throw new SchemaError(`detail(${id}) 표시할 수 없는 이미지 주소`);
    }
    if ((it.width !== undefined || it.height !== undefined) && (!hasImage || !hasDimensions(it))) {
      throw new SchemaError(`detail(${id}) 잘못된 이미지 크기`);
    }
    if (hasMovie && (panels.length !== 1 || !youtubeId(it.movieUrl))) {
      throw new SchemaError(`detail(${id}) 재생할 수 없는 영상 구성 또는 주소`);
    }
    if (it.viewOrder !== null) orders.push(it.viewOrder);
  }
  // 수집 응답은 저장 전에 정렬한다. 이미 저장된 데이터는 뷰어에 전달되는 순서 그대로 검사한다.
  if (category === undefined) orders.sort((a, b) => a - b);
  // 62번 원본은 1, 3, 4, 5, 6으로 공개됐다. 2번이 복원되면 연속 순번도 허용한다.
  const skipSecond = id === 62 && orders[1] === 3;
  if (orders.some((order, i) => order !== i + 1 + (skipSecond && i > 0 ? 1 : 0))) {
    throw new SchemaError(`detail(${id}) 패널 순번 중복 또는 누락`);
  }
}

export function dataDirectory(moduleUrl: string = import.meta.url): string {
  return fileURLToPath(new URL("../src/data/", moduleUrl));
}

function latestDate(stories: OutputStory[]) {
  return stories.map((story) => story.openDt).sort().at(-1);
}

// 배포 전 검증에도 동일한 규칙을 적용한다. 외부 요청이나 파일 변경은 없다.
export function checkSnapshot(dir = dataDirectory()) {
  const stories: OutputStory[] = JSON.parse(readFileSync(join(dir, "stories.json"), "utf8"));
  const meta = JSON.parse(readFileSync(join(dir, "data-meta.json"), "utf8"));
  if (!Array.isArray(stories) || !stories.length) throw new SchemaError("빈 스냅샷");
  const ids = new Set<number>();
  for (const story of stories) {
    validateItem(story, ids);
    if (!isNonEmptyString(story.openYear)) throw new SchemaError(`연도 그룹 누락: ${story.id}`);
    validatePanels(story.images, story.id, story.category);
  }
  if (
    meta.totalCount !== stories.length || meta.latestOpenDt !== latestDate(stories) ||
    !isNonEmptyString(meta.updatedAt) || !Number.isFinite(Date.parse(meta.updatedAt))
  ) {
    throw new SchemaError("회차 데이터와 메타데이터 불일치");
  }
  return meta;
}

function saveSnapshot(dir: string, stories: OutputStory[], updatedAt = new Date().toISOString()) {
  mkdirSync(dir, { recursive: true });
  const data = join(dir, "stories.json");
  const meta = join(dir, "data-meta.json");
  const stage = mkdtempSync(join(dir, ".refresh-"));
  const backup = join(stage, "original.json");
  const stagedData = join(stage, "stories.json");
  const stagedMeta = join(stage, "data-meta.json");
  let keepBackup = false;
  try {
    writeFileSync(stagedData, JSON.stringify(stories, null, 2));
    writeFileSync(stagedMeta, JSON.stringify({
      updatedAt,
      totalCount: stories.length,
      latestOpenDt: latestDate(stories),
    }, null, 2) + "\n");
    checkSnapshot(stage);

    // 같은 파일 시스템에서 교체한다. 두 번째 rename 실패 시 첫 파일을 되돌린다.
    if (existsSync(data)) copyFileSync(data, backup);
    renameSync(stagedData, data);
    try {
      renameSync(stagedMeta, meta);
    } catch (error) {
      keepBackup = true;
      if (existsSync(backup)) renameSync(backup, data);
      else unlinkSync(data);
      keepBackup = false;
      throw error;
    }
  } finally {
    if (!keepBackup) rmSync(stage, { recursive: true, force: true });
    else console.error(`복구 실패. 임시 파일 확인 필요: ${stage}`);
  }
}

async function measureImages(stories: OutputStory[], previous: OutputStory[] = []) {
  const result = await fillDimensions(stories.flatMap(s => s.images), previous.flatMap(s => s.images));
  console.log(`이미지 크기 신규 조회 ${result.requested}개, 미확인 ${result.missing}개`);
  return result;
}

// 기존 회차의 크기만 갱신했을 때는 마지막 전체 수집 일자를 바꾸지 않는다.
export async function measureSnapshot(dir = dataDirectory()) {
  const meta = checkSnapshot(dir);
  const stories: OutputStory[] = JSON.parse(readFileSync(join(dir, "stories.json"), "utf8"));
  const { requested } = await measureImages(stories);
  if (requested) saveSnapshot(dir, stories, meta.updatedAt);
}

function summarizeChanges(previous: OutputStory[], next: Pick<OutputStory, "id" | "subject">[]) {
  const previousIds = new Set(previous.map((story) => story.id));
  const nextIds = new Set(next.map((story) => story.id));
  const added = next.filter((story) => !previousIds.has(story.id));
  const missing = previous.filter((story) => !nextIds.has(story.id));
  const format = (stories: typeof next) =>
    stories.map(({ id, subject }) => `${id} ${subject.replace(/\s+/g, " ").trim()}`).join(" | ") || "none";

  console.log("기존 스냅샷과 공식 목록 비교");
  console.log(`  snapshot count: ${previous.length} -> ${next.length}`);
  console.log(`  added: ${format(added)}`);
  console.log(`  removed: ${format(missing)}`);
  return missing;
}

export async function main(dir = dataDirectory()) {
  console.log("📚 Fetching stories…");
  const list = await upstream<UpstreamListResponse>(
    "/trlibrary/trstory/list"
  );
  if (!list) {
    console.error("List fetch failed.");
    throw new Error("기존 스냅샷과 갱신 시각을 보존합니다.");
  }
  validateListResponse(list);

  const items: { item: UpstreamListYear["itemList"][0]; openYear: string }[] =
    [];
  for (const g of list.list) {
    for (const it of g.itemList) {
      items.push({ item: it, openYear: g.openYear });
    }
  }
  const outPath = join(dir, "stories.json");
  const previousCounts = new Map<number, number>();
  const previous: OutputStory[] = existsSync(outPath) ? JSON.parse(readFileSync(outPath, "utf8")) : [];
  const missing = summarizeChanges(previous, items.map(({ item }) => item));
  if (missing.length) {
    throw new Error(`기존 회차 누락: ${missing.map((story) => story.id).join(", ")}`);
  }
  for (const story of previous) previousCounts.set(story.id, story.images.length);
  console.log(`  found ${items.length} stories; fetching details…`);

  const out: OutputStory[] = [];
  let i = 0;
  for (const { item, openYear } of items) {
    i++;
    process.stdout.write(`\r  [${i}/${items.length}] ${item.id} ${item.subject.slice(0, 32)}                     `);
    await sleep(DELAY_MS);
    const detail = await upstream<UpstreamDetailResponse>(
      `/trlibrary/trstory/${item.id}`
    );
    if (!detail) throw new Error(`detail(${item.id}) 수집 실패 — 기존 스냅샷을 보존합니다.`);
    const validDetail = validateDetail(detail, item.id);
    const count = validDetail.info.itemList.length;
    const previousCount = previousCounts.get(item.id) ?? 0;
    if (count < previousCount) {
      throw new SchemaError(`detail(${item.id}) 패널 감소: ${previousCount} → ${count}`);
    }
    const images = validDetail.info.itemList
      .slice()
      .sort((a, b) => (a.viewOrder ?? 0) - (b.viewOrder ?? 0))
      .map((x) => ({
        imageUrl: x.imageUrl,
        movieUrl: x.movieUrl,
        viewOrder: x.viewOrder,
      }));
    out.push({
      id: item.id,
      subject: item.subject,
      category: item.category,
      openDt: item.openDt,
      openYear,
      hashTagSubject: item.hashTagSubject,
      thumbnail: item.thumbnail,
      images,
    });
  }
  process.stdout.write("\n");

  await measureImages(out, previous);
  saveSnapshot(dir, out);
  console.log(`전체 ${out.length}편 및 확인 시각 저장 완료`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === "--check") {
    console.log(checkSnapshot());
  } else if (process.argv[2] === "--weekly") {
    runWeekly({ collect: main, check: checkSnapshot, publish: process.argv[3] === "--publish" })
      .catch(() => { process.exitCode = 1; });
  } else {
    const action = process.argv[2] === "--measure" ? measureSnapshot : main;
    action().catch((err) => {
      console.error("Fatal:", err);
      process.exitCode = 1;
    });
  }
}
