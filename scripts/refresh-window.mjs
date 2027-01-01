// 1970-01-01은 목요일이다. 한국 시간 목요일 10:17은 UTC 01:17이다.
const anchor = Date.UTC(1970, 0, 1, 1, 17);
const week = 7 * 24 * 60 * 60 * 1000;

export function isCurrentRefresh(updatedAt, now = Date.now()) {
  const latestThursday = anchor + Math.floor((now - anchor) / week) * week;
  const checked = Date.parse(updatedAt);
  return checked >= latestThursday && checked <= now;
}
