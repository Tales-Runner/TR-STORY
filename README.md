# TR Story

[테런 스토리](https://tr-story.vercel.app/)는 테일즈런너 공식 웹툰과 영상을 모아 보는 비공식 뷰어다.

## 작품 찾기와 읽기

- 홈에서 시리즈와 회차 목록을 전환한다. 작품명, 회차명이나 태그를 검색하면 일치하는 회차로 바로 이동할 수 있다.
- 시리즈 주소와 대표 회차는 `src/lib/series.ts`의 `SERIES_CATALOG`에 고정한다. 검색이나 필터로 일부 회차만 남아도 표지는 유지한다.
- 시즌 1은 에필로그까지 이어지고 시즌 2는 라라in 테일즈 아카데미부터 시작한다. 카오스 정주행은 별도의 일곱 작품만 이어진다. 정주행 순서는 `src/lib/series.ts`에, 같은 날 공개된 회차의 순서는 `sameDayOrder`에 지정한다.
- 홈과 내 서재는 같은 순서로 이어 읽을 회차를 찾는다. 선택한 순서는 브라우저에 기억하며, 주소에 지정된 시즌이나 카오스 경로가 우선한다.
- 읽던 위치와 완료 여부는 브라우저에 저장한다. 영상은 직접 시청 완료로 표시할 수 있다. ‘내 서재’에서 JSON 파일로 백업하고 다른 브라우저의 기록과 합칠 수 있다.

## 기술 스택

Next.js 16 정적 내보내기, React 19, TypeScript 5, Tailwind CSS 4를 사용한다. Paperlogy 글꼴은 사이트와 함께 배포한다.

## 로컬 개발

```bash
npm ci
npm run dev
```

기본 주소는 `http://localhost:3000`이다. 저장소에 스냅샷이 있어 개발과 빌드에
공식 API 접속이 필요하지 않다.

```bash
npm run check:data   # 두 JSON의 일관성만 검사
npm run fetch-data -- --measure  # 기존 웹툰의 누락된 이미지 크기만 확인
npm run verify       # 데이터 검사, 타입 검사, 린트, 테스트
npm run build        # out/에 정적 페이지 생성
```

## 배포 및 데이터 갱신

운영 사이트는 Vercel의 Git 연동으로 `main`을 배포한다. GitHub Pages는
`.github/workflows/deploy.yml`에서 `/TR-STORY` 경로와 기존 주소용 설정으로 빌드한다.
Pages 워크플로에서는 빌드 전에 `npm run verify`로 스냅샷과 코드를 검사한다.
Pages 배포 직전에 빌드에 사용한 소스가 여전히 `main`의 최신 커밋인지 확인한다.
수집 실행에서는 검증한 데이터까지 기록한 커밋을 기준으로 확인한다.
운영 배포는 GitHub의 `main`을 기준으로 한다. CLI로 재배포할 때도 같은 커밋의 깨끗한 체크아웃을 사용한다.
`.vercelignore`는 `out`, `.next`, `node_modules`, 환경 파일과 빌드 캐시를 제외한다.

- **main 푸시** 시 커밋된 데이터로 두 사이트를 빌드한다. 배포 도중 공식 API를 호출하지 않는다.
- **매주 목요일 10시 17분(한국 시간)** 또는 Actions의 **Run workflow**에서
  `main`을 선택해 실행하면 공식 목록과 전체 상세를 수집한다. 검증과 Pages 빌드에
  성공한 경우에만 별도 작업이 두 JSON을 `main`에 기록한다.
  기본 `GITHUB_TOKEN`으로 만든 푸시는 새 Actions 실행을 시작하지 않으므로
  같은 실행에서 이미 빌드한 Pages 결과물을 배포한다.
- 저장소의 Pages 소스를 **GitHub Actions**로 지정하고, 갱신 작업이
  `contents: write`로 `main`에 푸시할 수 있어야 한다. 브랜치 보호 규칙이나
  동시 변경으로 푸시가 거절되면 해당 Pages 배포도 중단한다. Vercel Git 배포 상태는
  해당 커밋의 Vercel 검사에서 별도로 확인한다.

### 실패 진단 및 로컬 갱신

수집·저장·검증에 실패하면 작업은 실패하고 새 스냅샷을 배포하지 않는다.
Actions 요약에서 수집 결과와 마지막 확인 시각을 확인할 수 있다.
이전 GitHub Actions 실행에서 공식 API가 HTTP 403을 반환한 적이 있다.
로그의 HTTP 상태와 응답 일부를 확인하고, 필요한 경우 공식 API에 접근 가능한
로컬 환경에서 다음 순서로 갱신한다.

```bash
npm run fetch-data && npm run verify
git diff --stat -- src/data/stories.json src/data/data-meta.json
git add -- src/data/stories.json src/data/data-meta.json
git commit -m "data: refresh verified stories" -- src/data/stories.json src/data/data-meta.json
git push
```

웹툰은 이미지 URL별로 크기를 측정해 저장한다. 이미 측정한 URL은 재사용하고 새 이미지는
헤더만 읽어 너비와 높이를 확인한다. 크기를 확인하지 못한 컷은 뷰어의 기존 방식으로
표시하고 다음 수집 때 다시 측정한다. 크기만 보충하면 전체 수집 일자는 유지한다.

목록이 비었거나 기존 회차가 사라진 경우, 상세 조회 실패, 패널 수 감소,
순번 중복이나 공백을 발견하면 갱신을 중지한다. 영상의 빈 순번과 62번 회차의
기존 2번 공백은 허용한다. 목록과 상세의 요청별 제한 시간은 20초이며 최대 두 번 재시도한다.
두 파일을 임시 폴더에 먼저 쓰고 검사한다. 메타데이터 교체 실패 시 기존 회차 파일을 복원한다.
`updatedAt`은 마지막 전체 확인 시각이므로 새 회차가 없어도 바뀐다.
`latestOpenDt`는 최신 회차 공개일이다.

## 면책
- 본 프로젝트는 **비공식 미러** 이며, 모든 콘텐츠 권리는 RHAON
  Entertainment 및 Blomics 에 있다.
- 공식 페이지 바로가기: <https://tr.game.onstove.com/archive/trstory>
- 원본 권리자가 콘텐츠 제거를 요청하시는 경우 본 저장소 issue 로 알려
  주시면 신속히 제거한다.

## 개인정보 / 데이터 처리
사이트 사용자에게는 다음을 고지한다 (전체 안내문은 `/privacy` 페이지).
- **사용자 계정 없음** — 로그인 / 회원가입 기능이 존재하지 않는다.
- **방문 통계와 성능 측정**은 운영 사이트에서 Vercel Web Analytics와
  Speed Insights를 사용한다. 읽기 기록과 ‘내 서재’ 페이지는 측정에서 제외한다.
- **정적 호스팅**을 사용하며 호스팅·이미지 제공자는 요청 처리에 필요한 접속 정보를 받을 수 있다.
- **모든 사용자 기록 (책갈피 · 즐겨찾기 · 읽음 · 진행률) 은 사용자 본인의 브라우저
  IndexedDB 와 localStorage 에만 저장**되며 외부로 전송되지 않는다.
  운영자도 이를 조회할 수 없다.
- **외부 콘텐츠**는 이미지 호스트 `trimage.rhaon.co.kr`와 영상 플레이어 `www.youtube-nocookie.com`에서 불러온다. 공식 라이브러리 링크는 `tr.game.onstove.com`으로 연결된다.

### Vercel CLI 배포 원본 확인

로컬 빌드 결과는 `.vercelignore`로 제외한다. CLI로 운영 빌드를 올릴 때는 먼저 도메인 연결을 보류하고, 이번 배포의 ID로 원본 파일을 검사한다.

```sh
vercel deploy --prod --skip-domain
vercel api "/v6/deployments/$DEPLOYMENT_ID/files" | npm run check:upload
```

빌드가 준비되고 원본 검사까지 통과하면 해당 배포를 운영 도메인에 연결한다.
