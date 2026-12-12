import Link from "next/link";
import type { ReactNode } from "react";

type ListView = "series" | "episode";

export function LibraryNav({ current, onSelect, onSeriesReturn, children }: {
  current: ListView | "records";
  onSelect?: (view: ListView) => void;
  onSeriesReturn?: () => void;
  children?: ReactNode;
}) {
  return (
    <nav aria-label="주요 탐색" className="shelf-tools">
      {(["series", "episode"] as const).map((view) => (
        <Link key={view} href={view === "series" ? "/" : "/?view=episode"}
          prefetch={false} aria-current={current === view ? "page" : undefined}
          className="shelf-tab" onNavigate={(event) => {
            if (onSelect) {
              event.preventDefault();
              onSelect(view);
            } else if (view === "series") {
              onSeriesReturn?.();
            }
          }}>
          {view === "series" ? "시리즈" : "회차 목록"}
        </Link>
      ))}
      <Link href="/me/" prefetch={false} aria-current={current === "records" ? "page" : undefined} className="shelf-tab">
        내 기록
      </Link>
      {children}
    </nav>
  );
}
