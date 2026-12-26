import type { Metadata } from "next";
import Link from "next/link";

// 홈과 동일하게 공식 테런 share image 사용.
const OFFICIAL_OG_IMAGE =
  "https://trimage.rhaon.co.kr/images/trweb-public/og/share_img_800.png";

export const metadata: Metadata = {
  title: "개인정보 처리 안내",
  description:
    "TR Story의 책갈피·작품 찜·읽음 기록·진행률은 사용자 브라우저에 저장됩니다. 기록 파일의 내보내기와 가져오기도 기기 안에서 처리됩니다.",
  alternates: { canonical: "/privacy/" },
  openGraph: {
    title: "개인정보 처리 안내 — TR Story",
    description:
      "읽기 기록은 본인 브라우저에 저장됩니다. 방문 통계·성능 측정의 범위와 제외 항목을 안내합니다.",
    url: "/privacy/",
    images: [
      {
        url: OFFICIAL_OG_IMAGE,
        width: 800,
        height: 400,
        alt: "테일즈런너 — TR Story",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "개인정보 처리 안내 — TR Story",
    description:
      "읽기 기록은 기기에 저장되며, 공개 페이지의 방문 통계와 성능만 측정합니다.",
    images: [OFFICIAL_OG_IMAGE],
  },
};

export default function PrivacyPage() {
  return (
    <div className="mx-auto w-full max-w-[720px] px-4 pt-6 pb-24">
      <header className="mb-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-xs text-[var(--color-text-soft)] hover:text-[var(--color-brand)]"
        >
          스토리 목록
        </Link>
        <h1 className="mt-3 text-2xl font-bold text-[var(--color-text)]">
          개인정보 처리 안내
        </h1>
        <p className="mt-1 text-xs text-[var(--color-text-muted)]">
          최종 업데이트 2026-12-27
        </p>
      </header>

      <section className="space-y-2 mb-8">
        <h2 className="text-base font-bold text-[var(--color-text)]">
          요약 한 줄
        </h2>
        <p className="text-sm leading-relaxed text-[var(--color-text-soft)]">
          TR Story 는{" "}
          <span className="font-bold text-[var(--color-text)]">
            회원가입 · 광고가 없는
          </span>{" "}
          정적 사이트입니다. 사용자의 책갈피 · 작품 찜 · 읽음 기록 ·
          진행률은 모두
          본인의 브라우저 안에 저장되며 외부 서버로 전송되지 않습니다. 공개 운영 사이트에서는 방문 통계와 성능을 측정합니다. 호스팅·이미지 제공자는 파일 요청을 처리하기 위해 접속 정보를 받을 수 있습니다.
        </p>
        <p className="rounded-lg bg-[var(--color-brand-soft)] p-3 text-sm leading-relaxed">2026-10-26부터 공개 운영 사이트에 Vercel Web Analytics와 Speed Insights를 적용합니다. 읽기 기록과 ‘내 서재’ 페이지는 측정 대상에서 제외합니다.</p>
      </section>

      <Section title="1. 사이트 성격">
        <P>
          TR Story 는 테일즈런너(테런) 공식 라이브러리의 웹툰·영상을 모바일
          가독성을 위해 별도로 정리한{" "}
          <Strong>비공식 미러</Strong> 입니다. 운영자 개인 프로젝트로 광고·
          수익화·구독 모델이 없으며 사용자에게 어떠한 회원가입도 요청하지
          않습니다.
        </P>
      </Section>

      <Section title="2. 기기에만 저장하는 읽기 기록">
        <P>
          다음 항목은 사용자 브라우저의 IndexedDB 또는 localStorage 에만
          저장되며 외부로 전송되지 않습니다.
        </P>
        <Bullet>
          <B>책갈피</B> · 사용자가 직접 표시한 회차 ID 와 시각 (브라우저
          IndexedDB <Code>tr-story</Code> DB).
        </Bullet>
        <Bullet>
          <B>작품 찜</B> · 작품의 대표 회차 ID와 찜한 시각. 예전에 즐겨찾은 회차는 원래 회차 ID로 유지합니다.
        </Bullet>
        <Bullet>
          <B>읽음 기록</B> · 다 읽은 웹툰이나 시청 완료로 표시한 영상의 ID와 기록 시각.
        </Bullet>
        <Bullet>
          <B>읽기 진행률</B> · 회차별 진행률, 읽던 패널과 패널 안의 위치,
          마지막으로 읽은 시각. 목록 복귀를 위해 선택한 조건과 목록 위치도
          현재 탭에 저장합니다.
        </Bullet>
        <Bullet>
          <B>정주행 순서</B>는 다음에 방문할 때 같은 순서로 이어 읽을 수 있도록 이 브라우저에 저장합니다.
        </Bullet>
        <Bullet>
          <B>뷰어 조작 안내 표시 여부</B> · localStorage에 저장하는 표시값.
        </Bullet>
        <P className="mt-3">
          위 데이터는 사용자가 브라우저 설정에서 사이트 데이터를 삭제하면
          영구히 사라집니다. 운영자는 이를 다시 복구할 수 없습니다.
        </P>
        <P>‘내 서재’에서 기록을 파일로 내보내거나 가져올 수 있습니다. 파일 처리와 기록 합치기는 브라우저 안에서 이루어지며, 선택한 파일을 서버에 업로드하지 않습니다.</P>
      </Section>

      <Section title="3. 방문 통계와 성능 측정">
        <P>Vercel에 배포한 공개 운영 사이트에서 Web Analytics로 페이지별 방문 수·유입 경로·기기와 브라우저 유형·대략적인 접속 지역을 집계하고, Speed Insights로 로딩·반응 속도 등 성능을 측정합니다. 측정 데이터는 Vercel로 전송됩니다.</P>
        <P>통계용 쿠키를 사용하지 않습니다. Vercel Web Analytics는 요청 정보에서 만든 하루 단위 식별값으로 방문자를 집계하며, 운영자에게는 집계된 통계가 제공됩니다.</P>
        <P>전송 전에 페이지 주소의 검색어·필터 등 쿼리 문자열과 해시를 제거하고, ‘내 서재’ 페이지는 방문·성능 측정에서 제외합니다. 책갈피·작품 찜·읽던 위치·기록 파일 내용을 읽거나 전송하는 분석 기능은 없습니다. 회차 페이지의 방문 수는 통계에 포함됩니다.</P>
        <P>기존 GitHub Pages 주소, 미리보기 배포 및 로컬 개발에서는 분석 기능을 실행하지 않습니다. 무료 수집 한도에 도달하면 통계 수집이 일시 중단될 수 있습니다.</P>
        <P>상세 처리 방식: <A href="https://vercel.com/docs/analytics/privacy-policy">Web Analytics 개인정보 안내</A>, <A href="https://vercel.com/docs/speed-insights/privacy-policy">Speed Insights 개인정보 안내</A>.</P>
      </Section>

      <Section title="4. 우리가 수집·전송하지 않는 것">
        <Bullet>
          <B>계정 · 비밀번호 · 이메일</B> — 로그인 기능 자체가 없습니다.
        </Bullet>
        <Bullet>
          <B>추가 추적 도구</B> — Google Analytics, 광고용 픽셀, 맞춤 이벤트 추적을 사용하지 않습니다.
        </Bullet>
        <Bullet>
          <B>광고 추적기 · 픽셀</B> — 광고 자체가 없습니다.
        </Bullet>
        <Bullet>
          <B>쿠키</B> — 사이트가 직접 쿠키를 설정하지 않습니다. (브라우저가
          제3자 도메인에 보내는 일반 fetch 요청은 별도)
        </Bullet>
        <Bullet>
          <B>읽기 행동 전송</B> — 읽던 위치·책갈피·작품 찜을 서버로 보내는 기능은 없습니다. 호스팅 제공자의 일반 접속 로그와는 별개입니다.
        </Bullet>
      </Section>

      <Section title="5. 제3자 서비스">
        <P>
          사이트는 다음 외부 도메인의 콘텐츠를 사용자 브라우저로 직접 불러
          옵니다. 이 과정에서 사용자의 IP, User-Agent 등 일반적인 HTTP 요청
          정보가 해당 제3자 서버에 도달할 수 있으며, 그 부분은 각 서비스의
          정책을 따릅니다.
        </P>
        <Bullet>
          <B>GitHub Pages·Vercel</B> (호스팅) — 접속한 사이트 주소에 따라 HTML/CSS/JS 정적 파일을 제공합니다.
        </Bullet>
        <Bullet><B>Vercel</B> (방문 통계·성능 측정) — 위 3항에 설명한 범위로 측정 데이터를 처리합니다.</Bullet>
        <Bullet>
          <B>trimage.rhaon.co.kr</B> (이미지 호스트) — 웹툰 패널 이미지.
          공식 라이브러리의 원본 이미지를 그대로 직접 링크합니다.
        </Bullet>
        <Bullet>
          <B>www.youtube-nocookie.com</B>에서 영상 회차의 플레이어를 불러옵니다.
        </Bullet>
        <Bullet>
          공식 라이브러리나 댓글 링크를 누르면 <B>tr.game.onstove.com</B>으로 이동합니다.
        </Bullet>
      </Section>

      <Section title="6. 사용자 데이터 통제권">
        <Bullet>
          <B>전체 삭제</B>: 브라우저의 설정 → 개인정보 · 사이트 데이터 →
          현재 접속한 사이트 주소의 항목 삭제. IndexedDB · localStorage 가 함께
          비워집니다.
        </Bullet>
        <Bullet><B>기록 옮기기</B>: ‘내 서재’에서 기록 파일을 내보낸 뒤 새 주소나 다른 기기의 ‘내 서재’에서 가져오세요. 기존 기록을 유지하며 합칩니다. 파일을 다른 사람에게 공유하면 읽기 기록이 전달될 수 있습니다.</Bullet>
        <Bullet>
          <B>책갈피/작품 찜 개별 해제</B>: 작품 상세 화면이나 뷰어에서 해당 버튼을 다시
          눌러 해제 가능.
        </Bullet>
      </Section>

      <Section title="7. 콘텐츠 저작권 · 권리자 요청">
        <P>
          모든 웹툰·영상 콘텐츠의 권리는 RHAON Entertainment 및 Blomics 에
          있습니다. TR Story 는 모바일 가독성 향상을 목적으로 한 비공식
          미러이며, 원본 권리자가 콘텐츠 제거를 요청하시는 경우{" "}
          <A href="https://github.com/Tales-Runner/TR-STORY/issues">
            저장소 issue
          </A>
          를 통해 알려주시면 신속히 제거하겠습니다.
        </P>
      </Section>

      <Section title="8. 변경 안내">
        <P>
          본 안내문이 변경될 경우 동일 페이지의 &ldquo;최종 업데이트&rdquo;
          날짜가 갱신됩니다. 데이터 처리 범위가 바뀌면 이 페이지에 변경 내용과 적용일을 안내합니다.
        </P>
      </Section>

      <footer className="mt-12 border-t border-[var(--color-border)] pt-6 text-xs text-[var(--color-text-muted)]">
        TR Story 는 비공식 미러로, 모든 콘텐츠 권리는 RHAON Entertainment 및
        Blomics 에 있습니다. 공식 페이지:{" "}
        <a
          href="https://tr.game.onstove.com/archive/trstory"
          target="_blank"
          rel="noreferrer noopener"
          className="underline"
        >
          tr.game.onstove.com/archive/trstory
        </a>
      </footer>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-8 space-y-2">
      <h2 className="text-base font-bold text-[var(--color-text)]">{title}</h2>
      <div className="space-y-2">{children}</div>
    </section>
  );
}

function P({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p
      className={`text-sm leading-relaxed text-[var(--color-text-soft)] ${className ?? ""}`}
    >
      {children}
    </p>
  );
}

function Bullet({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-2 text-sm leading-relaxed text-[var(--color-text-soft)]">
      <span className="mt-1.5 inline-block w-1 h-1 rounded-full bg-[var(--color-text-muted)] shrink-0" />
      <span className="flex-1">{children}</span>
    </div>
  );
}

function B({ children }: { children: React.ReactNode }) {
  return <span className="font-bold text-[var(--color-text)]">{children}</span>;
}

function Strong({ children }: { children: React.ReactNode }) {
  return (
    <span className="font-bold text-[var(--color-brand-strong)]">
      {children}
    </span>
  );
}

function Code({ children }: { children: React.ReactNode }) {
  return (
    <code className="rounded bg-[var(--color-surface-alt)] px-1.5 py-0.5 text-[12px] font-mono text-[var(--color-text)]">
      {children}
    </code>
  );
}

function A({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      className="underline text-[var(--color-brand-strong)] hover:text-[var(--color-brand)]"
    >
      {children}
    </a>
  );
}
