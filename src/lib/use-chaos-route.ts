"use client";
import { useEffect, useSyncExternalStore } from "react";
import { parseHomeFilters, rememberReadingRoute, resolveReadingRoute, type ReadingRoute } from "./list-navigation";
import { CHAOS_ORDER } from "./series";

function subscribe(update: () => void) {
  window.addEventListener("popstate", update);
  window.addEventListener("storage", update);
  return () => {
    window.removeEventListener("popstate", update);
    window.removeEventListener("storage", update);
  };
}
const currentRoute = () => resolveReadingRoute(window.location.search);

export function useReadingRoute() {
  const route = useSyncExternalStore(subscribe, currentRoute, () => undefined);
  useEffect(() => {
    if (route && parseHomeFilters(window.location.search).route === route) rememberReadingRoute(route);
  }, [route]);
  return route;
}

export function isChaosRoute(route: ReadingRoute | undefined, seriesId: string) {
  return route === "chaos" && CHAOS_ORDER.includes(seriesId);
}

export function useChaosRoute(seriesId: string) {
  return isChaosRoute(useReadingRoute(), seriesId);
}
