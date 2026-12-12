import type { ReadingPosition, StoryEntry } from "./db";
import { normalizeReadingTimes } from "./reading-backup";
import { validPosition } from "./reading-position";

// 페이지 종료로 트랜잭션이 중단될 수 있어 커밋 전까지 위치와 완독 의도를 함께 보관한다.
const prefix = "tr-story.pending-progress.";

interface Checkpoint {
  scrollProgress: number;
  lastReadAt: number;
  position?: ReadingPosition;
  completedAt?: number;
}
interface Pending {
  id: number;
  value: Checkpoint;
  raw: string;
}

function readPending(id: number): Pending | undefined {
  try {
    const raw = localStorage.getItem(prefix + id);
    if (!raw) return;
    const value: Checkpoint = JSON.parse(raw);
    if (!value || !Number.isSafeInteger(value.lastReadAt) || value.lastReadAt < 0 ||
        !Number.isFinite(value.scrollProgress) || value.scrollProgress < 0 || value.scrollProgress > 1 ||
        (value.completedAt !== undefined && (!Number.isSafeInteger(value.completedAt) || value.completedAt <= 0)) ||
        (value.position !== undefined && !validPosition(value.position, Number.MAX_SAFE_INTEGER))) return;
    return { id, value, raw };
  } catch { return; }
}

export function pendingProgress(): Pending[] {
  let keys: string[];
  try { keys = Object.keys(localStorage); } catch { return []; }
  const records: Pending[] = [];
  for (const key of keys) {
    if (!key.startsWith(prefix)) continue;
    const id = Number(key.slice(prefix.length));
    if (!Number.isSafeInteger(id) || id <= 0 || key !== prefix + id) continue;
    const pending = readPending(id);
    if (pending) records.push(pending);
  }
  return records;
}

export function clearPending({ id, raw }: Pending) {
  try {
    const key = prefix + id;
    if (localStorage.getItem(key) === raw) localStorage.removeItem(key);
  } catch { /* IndexedDB에 저장됨 */ }
}

function applyCheckpoint(entry: StoryEntry | undefined, { id, value }: Pending, now: number) {
  const next = normalizeReadingTimes(entry ?? { id, readAt: 0 }, now);
  const at = value.lastReadAt > now ? 0 : value.lastReadAt;
  if ((next.lastReadAt ?? 0) > at) return next;
  next.lastReadAt = at;
  next.scrollProgress = value.scrollProgress;
  if (value.position) next.position = { panel: value.position.panel, offset: value.position.offset };
  else delete next.position;
  // 과거 버전의 100% 위치만으로는 영상 시청 완료 여부를 판단할 수 없다.
  if (value.completedAt && !next.readAt) next.readAt = Math.min(value.completedAt, now);
  return next;
}

export function withPendingProgress(entries: StoryEntry[], pending: Pending[]) {
  const now = Date.now();
  const merged = new Map(entries.map((entry) => [entry.id, normalizeReadingTimes(entry, now)]));
  for (const record of pending) {
    merged.set(record.id, applyCheckpoint(merged.get(record.id), record, now));
  }
  return Array.from(merged.values());
}

export function currentProgress(id: number, entry: StoryEntry | undefined) {
  const pending = readPending(id);
  if (pending) return applyCheckpoint(entry, pending, Date.now());
  return entry && normalizeReadingTimes(entry, Date.now());
}

function commit(db: IDBDatabase, pending: Pending) {
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("stories", "readwrite");
    const store = tx.objectStore("stories");
    const get = store.get(pending.id);
    get.onsuccess = () => {
      store.put(applyCheckpoint(get.result, pending, Date.now()));
    };
    tx.oncomplete = () => { clearPending(pending); resolve(); };
    tx.onabort = tx.onerror = () => reject(tx.error);
  });
}

export async function saveProgress(
  open: () => Promise<IDBDatabase>, id: number, scrollProgress: number,
  position?: ReadingPosition, completed = false,
) {
  const lastReadAt = Date.now();
  // 끝까지 읽은 뒤 바로 위로 스크롤해도 아직 커밋되지 않은 완독 의도를 보존한다.
  const completedAt = readPending(id)?.value.completedAt ?? (completed ? lastReadAt : undefined);
  const value = { scrollProgress, lastReadAt, position, completedAt };
  const raw = JSON.stringify(value);
  try { localStorage.setItem(prefix + id, raw); } catch { /* IndexedDB로 계속 저장 */ }
  await commit(await open(), { id, value, raw });
  return true;
}

export async function recoverProgress(db: IDBDatabase) {
  // 실패한 회차만 다음 실행까지 남긴다. 조회와 백업에는 대기 기록도 포함한다.
  await Promise.allSettled(pendingProgress().map((record) => commit(db, record)));
}
