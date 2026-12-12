import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db, type StoryEntry } from "./db";
import { recoverProgress, saveProgress } from "./progress-checkpoint";
import { measureReadingProgress } from "./reading-position";

const key = (id: number) => "tr-story.pending-progress." + id;
const position = { panel: 2, offset: 0.6 };

function testDatabase(failId?: number) {
  const entries = new Map<number, StoryEntry>();
  const database = {
    transaction() {
      const tx = {
        onabort: () => {},
        oncomplete: () => {},
        objectStore() {
          return {
            get(id: number) {
              const request = { result: entries.get(id), onsuccess: () => {} };
              queueMicrotask(() => {
                request.onsuccess();
                if (id === failId) tx.onabort();
                else tx.oncomplete();
              });
              return request;
            },
            getAll() {
              const request = { result: Array.from(entries.values()), onsuccess: () => {} };
              queueMicrotask(() => {
                request.onsuccess();
                tx.oncomplete();
              });
              return request;
            },
            put(value: StoryEntry) {
              if (value.id !== failId) entries.set(value.id, value);
            },
          };
        },
      };
      return tx;
    },
  } as unknown as IDBDatabase;
  return { entries, database };
}

beforeEach(() => {
  vi.stubGlobal("localStorage", {
    getItem(name: string) { return localStorage[name] ?? null; },
    setItem(name: string, value: string) { localStorage[name] = value; },
    removeItem(name: string) { delete localStorage[name]; },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("pending reading records", () => {
  it("keeps a failed recovery retryable without blocking other stories, queries or backup", async () => {
    const { entries, database } = testDatabase(1);
    entries.set(3, { id: 3, readAt: 300, favoritedAt: 200 });
    localStorage.setItem(key(1), JSON.stringify({ scrollProgress: 1, lastReadAt: 100, completedAt: 100, position }));
    localStorage.setItem(key(2), JSON.stringify({ scrollProgress: 0.4, lastReadAt: 200 }));
    localStorage.setItem(key(4), JSON.stringify({ scrollProgress: 1, lastReadAt: 100, position: { panel: -1, offset: 0 } }));
    localStorage.setItem(key(5), "invalid");
    const indexedDB = {
      open() {
        const req = { result: database, onsuccess: () => {} };
        queueMicrotask(() => req.onsuccess());
        return req;
      },
    };
    vi.stubGlobal("window", { indexedDB });
    vi.stubGlobal("indexedDB", indexedDB);
    expect(await db.stories.get(3)).toMatchObject({ id: 3, favoritedAt: 200 });
    expect(await db.stories.get(1)).toMatchObject({ readAt: 100, position });
    expect(await db.stories.getAll()).toHaveLength(3);
    expect(await db.stories.exportEntries()).toContainEqual({ id: 1, readAt: 100, lastReadAt: 100, scrollProgress: 1, position });
    expect((await db.stories.readEntries()).hasPending).toBe(true);
    expect(entries.get(2)).toMatchObject({ scrollProgress: 0.4, lastReadAt: 200 });
    expect(localStorage.getItem(key(2))).toBeNull();
    expect(localStorage.getItem(key(1))).not.toBeNull();

    localStorage.setItem(key(2), JSON.stringify({ scrollProgress: 0.8, lastReadAt: 400 }));
    await db.stories.importEntries([{ id: 2, readAt: 0, lastReadAt: 300, scrollProgress: 0.3, bookmarkedAt: 500 }]);
    expect(entries.get(2)).toMatchObject({ scrollProgress: 0.8, lastReadAt: 400, bookmarkedAt: 500 });
    expect(localStorage.getItem(key(2))).toBeNull();
    expect(localStorage.getItem(key(1))).not.toBeNull();
  });

  it("queues completion synchronously, then recovers both the read flag and latest position", async () => {
    const { database, entries } = testDatabase();
    const interrupted = () => Promise.reject(new Error("page closed"));
    const save = saveProgress(interrupted, 7, 1, position, true);
    const first = JSON.parse(localStorage.getItem(key(7))!);
    expect(first.completedAt).toBeGreaterThan(0);
    await expect(save).rejects.toThrow();
    await expect(saveProgress(interrupted, 7, 0.4, position)).rejects.toThrow();
    entries.set(7, { id: 7, readAt: 0, bookmarkedAt: 12 });
    await recoverProgress(database);
    expect(entries.get(7)).toMatchObject({ scrollProgress: 0.4, position, readAt: first.completedAt, bookmarkedAt: 12 });
    expect(localStorage.getItem(key(7))).toBeNull();
  });

  it("does not infer video completion from a legacy percentage, but persists a manual completion", async () => {
    const { database, entries } = testDatabase();
    localStorage.setItem(key(1), JSON.stringify({ lastReadAt: 200, scrollProgress: 1 }));
    await recoverProgress(database);
    expect(entries.get(1)?.readAt).toBe(0);
    await saveProgress(async () => database, 1, 1, undefined, true);
    expect(entries.get(1)?.readAt).toBeGreaterThan(0);
  });

  it("resolves clock skew without replaying a stale checkpoint over a newer local position", async () => {
    const { database, entries } = testDatabase();
    const future = Date.now() + 86400000;
    entries.set(1, { id: 1, readAt: 300, lastReadAt: future, position });
    entries.set(2, { id: 2, readAt: 0, lastReadAt: 300, scrollProgress: 0.6 });
    entries.set(3, { id: 3, readAt: 0, lastReadAt: 300, scrollProgress: 0.6 });
    localStorage.setItem(key(1), JSON.stringify({ lastReadAt: 400, scrollProgress: 0.5 }));
    localStorage.setItem(key(2), JSON.stringify({ lastReadAt: future, scrollProgress: 0.8 }));
    localStorage.setItem(key(3), JSON.stringify({ lastReadAt: 200, scrollProgress: 0.8 }));
    await recoverProgress(database);
    expect(entries.get(1)).toEqual({ id: 1, readAt: 300, lastReadAt: 400, scrollProgress: 0.5 });
    expect(entries.get(2)?.scrollProgress).toBe(0.6);
    expect(entries.get(3)?.scrollProgress).toBe(0.6);
    entries.set(4, { id: 4, readAt: 0, lastReadAt: future });
    await saveProgress(async () => database, 4, 0.1, position);
    expect(entries.get(4)).toMatchObject({ scrollProgress: 0.1, position });
    expect(entries.get(4)!.lastReadAt).toBeLessThan(future);
  });

  it("preserves a later pending save while an earlier transaction finishes", async () => {
    const { database } = testDatabase();
    const first = saveProgress(async () => database, 1, 0.2);
    const newer = JSON.stringify({ scrollProgress: 0.8, lastReadAt: Date.now() });
    localStorage.setItem(key(1), newer);
    await first;
    expect(localStorage.getItem(key(1))).toBe(newer);
  });
});

describe("viewer completion", () => {
  it("requires the actual end and every loaded panel, including a late or retried image", () => {
    const panels = [true, false].map((loaded, i) => ({
      dataset: { loaded: String(loaded) },
      getBoundingClientRect: () => ({ top: i * 400, bottom: (i + 1) * 400, height: 400 }),
    }));
    let bottom = 800;
    const container = {
      getBoundingClientRect: () => ({ top: 0, bottom }),
      querySelectorAll: () => panels,
    } as unknown as HTMLElement;
    expect(measureReadingProgress(container)).toMatchObject({ completed: false, pendingThrough: 1, failedPanel: -1 });
    Object.assign(panels[1].dataset, { ready: "true" });
    expect(measureReadingProgress(container)).toMatchObject({ completed: false, pendingThrough: 1, failedPanel: 1 });
    panels[1].dataset.loaded = "true";
    expect(measureReadingProgress(container)).toMatchObject({ completed: true, progress: 1 });
    bottom = 700;
    expect(measureReadingProgress(container)).toMatchObject({ completed: false, pendingThrough: -1 });
    panels.length = 0;
    expect(measureReadingProgress(container)).toBeUndefined();
  });
});
