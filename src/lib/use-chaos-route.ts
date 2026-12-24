"use client";
import { useSyncExternalStore } from "react";
import { CHAOS_ORDER } from "./series";

function subscribe(update: () => void) {
  window.addEventListener("popstate", update);
  return () => window.removeEventListener("popstate", update);
}
const isChaos = () => new URLSearchParams(window.location.search).get("route") === "chaos";

// 정적 회차 주소는 공유하고 카오스 정주행에서 들어온 경우만 이웃 작품을 바꾼다.
export function useChaosRoute(seriesId: string) {
  return useSyncExternalStore(subscribe, isChaos, () => false) && CHAOS_ORDER.includes(seriesId);
}
