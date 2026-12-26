import { imageSize } from "image-size";
import { isSafeImageUrl } from "../src/lib/format";
import type { StoryImage } from "../src/lib/types";

type Size = { width: number; height: number };

export function hasDimensions(panel: StoryImage): panel is StoryImage & Size {
  return Number.isSafeInteger(panel.width) && (panel.width ?? 0) > 0 &&
    Number.isSafeInteger(panel.height) && (panel.height ?? 0) > 0;
}

// 서버가 Range를 무시해도 긴 웹툰 이미지를 통째로 메모리에 올리지 않는다.
async function readHeader(url: string, limit: number) {
  const res = await fetch(url, {
    redirect: "error",
    headers: { Range: `bytes=0-${limit - 1}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok || !res.body) {
    await res.body?.cancel();
    throw new Error(`이미지 응답 ${res.status}`);
  }
  const reader = res.body.getReader();
  const header = new Uint8Array(limit);
  let length = 0;
  try {
    while (length < limit) {
      const { value, done } = await reader.read();
      if (done) break;
      const chunk = value.subarray(0, limit - length);
      header.set(chunk, length);
      length += chunk.length;
      try {
        const { width, height, orientation } = imageSize(header.subarray(0, length));
        const size = orientation && orientation >= 5 && orientation <= 8
          ? { width: height, height: width } : { width, height };
        if (Number.isSafeInteger(width) && Number.isSafeInteger(height) && width > 0 && height > 0) return size;
      } catch {
        // 마커가 다음 조각에 걸쳐 있을 수 있다.
      }
    }
  } finally {
    await reader.cancel();
  }
  return length === limit ? "incomplete" : undefined;
}

async function measure(url: string): Promise<Size | undefined> {
  if (!isSafeImageUrl(url)) return;
  try {
    // 테런어드벤처 6편은 크기 정보 앞에 수 MB의 JPEG 부가 정보가 있다.
    for (const limit of [4096, 512 * 1024, 8 * 1024 * 1024]) {
      const size = await readHeader(url, limit);
      if (size !== "incomplete") return size;
    }
  } catch {
    // 일시적인 이미지 서버 오류는 회차 갱신을 막지 않는다. 다음 수집 때 다시 확인한다.
    return;
  }
}

export async function fillDimensions(panels: StoryImage[], previous: StoryImage[] = []) {
  const known = new Map<string, Size>();
  for (const panel of [...previous, ...panels]) {
    if (panel.imageUrl && hasDimensions(panel)) {
      known.set(panel.imageUrl, { width: panel.width, height: panel.height });
    }
  }
  // 파일명은 콘텐츠마다 다르다. 같은 회차라도 주소가 바뀌면 새로 측정한다.
  const pending = new Set<string>();
  for (const { imageUrl } of panels) {
    if (imageUrl && !known.has(imageUrl)) pending.add(imageUrl);
  }
  const urls = pending.values();
  async function worker() {
    for (const url of urls) {
      const size = await measure(url);
      if (size) known.set(url, size);
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, pending.size) }, worker));
  let missing = 0;
  for (const panel of panels) {
    if (!panel.imageUrl) continue;
    const size = known.get(panel.imageUrl);
    if (size) Object.assign(panel, size);
    else missing++;
  }
  return { requested: pending.size, missing };
}
