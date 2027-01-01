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

- **main 푸시** 시 커밋된 데이터로 두 사이트를 빌드합니다. 배포 중에는 공식 API를 호출하지 않습니다.
- **목요일 10시 17분**에 Mac 수집기가 공식 목록과 전체 회차를 확인합니다. 아래의 설치 절차로 활성화합니다.
- **목요일 18시 17분**에 GitHub Actions가 이번 주 전체 확인 시각을 검사합니다.
  갱신이 끝났다면 추가 수집과 배포를 생략합니다. 미갱신 상태라면 GitHub에서 보충 수집을 시도합니다.
  두 시각은 한국 시간 기준이며 예약 실행은 지연될 수 있습니다.
- Actions에서 **Run workflow**로 `main`을 선택하면 주간 확인 여부와 관계없이 수집합니다.
  Actions에서 수집한 데이터는 검사와 Pages 빌드를 통과한 뒤에만 `main`에 기록됩니다.
  기본 `GITHUB_TOKEN`으로 푸시한 경우 같은 실행에서 Pages 결과물을 배포합니다.
- Pages 소스는 **GitHub Actions**로 지정합니다. 갱신 작업에는 `contents: write` 권한이 필요합니다.
  동시 변경 등으로 푸시가 거절되면 해당 Pages 배포도 중단합니다.

### Mac에서 주간 수집하기

macOS 계정에서 Node.js 22와 Git을 사용할 수 있어야 합니다. `npm ci` 이후 목적에 맞는 명령 하나를 실행하세요.

```bash
npm run refresh:install               # 이 Mac에만 저장
npm run refresh:install -- --publish   # 검증된 데이터 두 파일을 main에 자동 푸시
```

설치 직후와 로그인 시, 매일 Mac 현지 시간 10시 17분에 실행 여부를 점검합니다.
한국 시간 목요일 10시 17분 이후의 성공 기록이 있으면 그 주에는 다시 수집하지 않습니다.
Mac이 꺼져 있었다면 다음 로그인이나 다음 점검 때 보충합니다.
자동 푸시에는 터미널 입력 없이 사용할 수 있는 Git 인증과 커밋 작성자 설정이 필요합니다.

수집기는 설치 시점의 코드와 의존성을 내장 디스크에 묶어 둡니다. 임시 폴더에 받은
`main`의 데이터만 사용하며 현재 작업 폴더는 변경하지 않습니다. 검증 중 원격이 앞서가면
푸시를 중단합니다. 수집 코드를 바꾸거나 설치에 사용한 Node 실행 파일을 옮기면 다시 설치하세요.

실패하면 macOS 알림을 요청합니다. 표시 여부는 시스템 알림 설정에 따릅니다.
`~/Library/Application Support/TR-STORY/Refresh/`에서 `refresh.log`, `errors.log`와 로컬 모드의
`snapshot-*` 폴더를 확인할 수 있습니다. 예약 실행을 해제하려면 다음 명령을 사용하세요.

```bash
plist="$HOME/Library/LaunchAgents/app.tr-story.refresh.plist"
launchctl bootout "gui/$(id -u)" "$plist"
mv "$plist" "$plist.disabled"
```

### 실패 진단 및 로컬 갱신

수집·저장·검증에 실패하면 작업은 실패하고 새 스냅샷을 배포하지 않는다.
Actions 요약에서 수집 결과와 마지막 확인 시각을 확인할 수 있다.
HTTP 401 또는 403은 반복 호출을 중단합니다. 작업 요약과 로그에서 실패 원인을 확인하세요.
공식 API에 접근할 수 있는 로컬 환경에서는 다음 순서로 직접 갱신할 수도 있습니다.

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

### Vercel 배포 원본 확인

연결된 프로젝트의 `.vercel/project.json`과 로그인한 Vercel CLI를 사용합니다.
CLI가 PATH에 없다면 `VERCEL_BIN`에 실행 파일 경로를 지정하세요. Git 연동 배포에는 GitHub CLI도 필요합니다.

```sh
npm run check:deployment
npm run check:deployment -- tr-story.vercel.app "$(git rev-parse HEAD)"
npm run check:deployment -- "$DEPLOYMENT_ID"
```

첫 명령은 현재 운영 배포의 원본을 검사합니다. 두 번째 명령은 배포 커밋과 로컬 HEAD도 대조합니다.
Git 연동은 Vercel이 지정한 GitHub 저장소와 커밋의 파일 목록을 검사합니다.
CLI 직접 업로드에는 [Vercel 파일 목록 API](https://vercel.com/docs/rest-api/deployments/list-deployment-files)를 사용합니다.
직접 배포할 때는 `vercel deploy --prod --skip-domain`으로 먼저 빌드하고,
배포 ID를 사용한 세 번째 검사를 통과한 후에 운영 도메인을 연결하세요.
