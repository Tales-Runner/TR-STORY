"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { homeQuery, parseHomeFilters, rememberReadingRoute, updateHomeFilters, type HomeFilters } from "./list-navigation";
import { useReadingRoute } from "./use-chaos-route";

export function useHomeFilters() {
  const [filters, setFilters] = useState(() => parseHomeFilters(""));
  const [loaded, setLoaded] = useState(false);
  const current = useRef(filters);
  const route = useReadingRoute();

  useEffect(() => {
    const read = () => {
      current.current = parseHomeFilters(window.location.search);
      setFilters(current.current);
      setLoaded(true);
    };
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);

  const update = useCallback((patch: Partial<HomeFilters>, push = false) => {
    const next = updateHomeFilters(current.current, patch);
    if (patch.route) rememberReadingRoute(patch.route);
    current.current = next;
    const href = window.location.pathname + homeQuery(next);
    if (href !== window.location.pathname + window.location.search) {
      if (push) window.history.pushState(null, "", href);
      else window.history.replaceState(null, "", href);
    }
    setFilters(next);
  }, []);

  // 저장된 순서는 검색·정렬을 공유할 때 주소에 추가하지 않는다.
  return { filters, route: filters.route ?? route, update, loaded };
}
