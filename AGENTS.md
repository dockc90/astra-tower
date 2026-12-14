# AGENTS.md — 프로젝트 운영·동기화·자동 배포 규칙

이 문서는 AI 에이전트가 본 프로젝트(`astra-tower`)에서 작업할 때 **항상 준수해야 하는 영구 규칙**입니다.

---

## 1. 인프라 및 프로젝트 요약

- **Vercel Team / Project**: `dockc/astra-tower` (Vercel Pro)
- **GitHub 원격 저장소**: `https://github.com/dockc90/astra-tower.git` (`main` 브랜치)
- **컴퓨트 & 리전**: Fluid Compute 활성화 (`"fluid": true`), 기본 리전 도쿄 고정 (`"regions": ["hnd1"]`)
- **프레임워크**: Vite + TypeScript (`dist` 빌드 출력, Capacitor 모바일 패키징 겸용)
- **DB / 스토리지**: 현재 별도 DB·스토리지 미사용 (`package.json`에 `db:migrate` 스크립트가 추가되면 동기화 및 배포 절차에서 자동 감지·연동)

---

## 2. 터미널 실행 및 보안 필수 규칙

1. **Windows PowerShell 5.1 호환 실행**
   - Windows PowerShell 환경에서는 반드시 `npm.cmd`, `npx.cmd`를 사용한다.
   - PowerShell 5.1에서 지원하지 않는 `&&`, `||` 연산자 체이닝을 사용하지 않고 개별 명령 호출, `;` + `$LASTEXITCODE` 확인, 또는 Node ESM 스크립트(`scripts/*.mjs`)로 실행한다.
2. **비밀 값 노출 절대 금지**
   - `.env`, `.env.local` 등 환경변수 파일의 실제 비밀 값을 터미널 표준출력/표준에러, 로그, 에이전트 응답 어디에도 절대 출력하지 않는다 (`cat .env.local`, `Get-Content .env.local` 등 금지).
3. **민감 파일 및 로컬 상태 커밋 절대 금지**
   - `.env`, `.env*`(**단, `.env.example`만 예외 허용**), `.vercel/`, `.local/`은 어떤 경우에도 Git에 스테이징하거나 커밋하지 않는다.
   - 커밋 전 반드시 `git status --short` 또는 `git diff --cached --name-only`로 민감 파일 미포함 여부를 검증한다.

---

## 3. 한글 단축어 실행 체계

사용자가 아래 단축어(또는 동일한 의도의 표현)를 입력하면 정해진 절차를 즉시 실행한다.

### ① `"동기화해줘"` / `"최신 코드랑 환경변수 동기화해줘"`
- 실행 명령:
  ```powershell
  npm.cmd run sync
  ```
- 수행 동작 (`scripts/sync.mjs`):
  1. 커밋되지 않은 로컬 변경사항(`git status --porcelain`)이 없을 때만 안전하게 `git pull --ff-only` 수행 (변경사항 존재 시 경고 후 건너뜀)
  2. `node_modules` 부재 또는 `package.json` / `package-lock.json` SHA-256 해시 변경 시(또는 `--install` 지정 시)에만 `npm install` 실행
  3. Vercel 인증 및 `.vercel/project.json` 확인(없으면 `dockc/astra-tower` 자동 연결) 후 `vercel env pull .env.local --environment development --yes --scope dockc`로 `.env.local` 갱신 (값 비노출)
  4. `package.json`에 `db:migrate` 스크립트가 존재하면 자동 실행 (`--skip-migrate` 지정 시 제외)

### ② `"환경변수 올려줘"`
- 실행 명령:
  ```powershell
  npm.cmd run env:push
  ```
  *(사전 점검 시: `npm.cmd run env:push -- --dry-run`)*
- 수행 동작 (`scripts/env-push.mjs`):
  1. 로컬 `.env.local`을 파싱(BOM 제거, `stdin` 파이프 전달로 `\r\n` 오염 및 CLI 인자 노출 방지)하여 **Vercel `Development` 환경에만** 업로드
  2. 시스템 키(`VERCEL`, `VERCEL_*`, `TURBO_*`, `NX_*`, `TURSO_*`, `BLOB_*`, `POSTGRES_*`, `KV_*`) 및 빈 값 자동 제외
  3. `Production` 또는 `Preview`와 함께 묶인 공유 키는 덮어쓰지 않고 보호(`skippedProtected`)
  4. `Development` 단독 기존 키는 `--force` 갱신, `NEXT_PUBLIC_*` / `VITE_*` 키는 `--type config` 적용, 키 이름과 개수만 요약 출력

### ③ `"다 올려줘"` / `"환경변수 올리고 커밋 푸시해줘"`
아래 순서를 **처음부터 끝까지 순차 실행**하여 Production 배포까지 완료한다:
1. **환경변수 업로드**: `npm.cmd run env:push` 실행
2. **민감 파일 검증 및 Git 커밋 & 푸시**:
   - `git status --short`로 `.env*`(`.env.example` 제외), `.vercel/`, `.local/` 미포함 확인
   - 변경 파일 스테이징(`git add`) → 명확한 커밋 메시지로 `git commit` → `git push` (최초 푸시 시 `git push -u origin main`)
3. **DB 마이그레이션 선행 (해당 시)**:
   - `package.json`에 `db:migrate`가 있고 신규 마이그레이션이 존재하면 배포 전 선행 실행
4. **Vercel Production 배포**:
   - `npm.cmd run deploy` (`npx.cmd vercel deploy --prod --yes --scope dockc`) 실행 후 최종 Production 배포 URL 확인 및 보고

---

## 4. 기본 자동 실행 규칙 (항상 `"다 올려줘"`)

- 코드, 설정 파일, 또는 로컬 `.env.local`을 수정·생성·삭제하는 **모든 구현/수정 작업을 마치면**, 사용자가 별도로 `"다 올려줘"`라고 말하지 않아도 **항상 위 ③ `"다 올려줘"` 절차를 자동으로 끝까지 실행하고 완료**한다.
- **예외**: 단순 코드 설명·질의응답·상태 조회 등 읽기 전용 작업이거나, 사용자가 명시적으로 커밋/푸시/배포 보류를 지시한 경우에는 실행하지 않는다.

---

## 5. 기획서 및 멀티 PC 작업 이어받기 필수 참조 문서

새로운 PC나 새 대화 세션에서 작업을 이어갈 때 에이전트는 작업 시작 전 아래 문서를 먼저 확인하여 기획·에셋 컨펌 규칙을 그대로 승계한다:

- **`docs/HANDOFF_STATUS.md`**: 현재 진행 단계, `ego` 브라우저(`dockc90japan@gmail.com`) + **5후보 생성 후 유저 통과(`"통과"`) 시에만 게임 적용** 원칙, 바로 이어서 수행할 다음 작업 목록 (슬롯바운드 벤치마킹 신규 트랙 포함)
- **`docs/SLOTBOUND_BENCHMARK_PLAN.md` & `slotbound.html` (`src/slotbound/`)**: 1인 개발 스팀 흥행작 《슬롯바운드(Slotbound)》 벤치마킹 마스터 기획서 및 즉시 플레이 가능한 3×3 슬롯 오토배틀 디펜스 MVP 프로토타입 (`https://astra-tower.vercel.app/slotbound.html`)
- **`docs/GAME_DESIGN_PLAN.md`**: 최종 확정 마스터 게임 기획서 (초기 캐릭터 10인 불꽃띠 변신, 투구 투명화 옵션, 8부위×5등급×최대 `+15`강, 장비 자랑 게시판, 정규 50층 탑뷰 자동이동 토벌, 무과금 완주 보장 설계)
- **`docs/CANDIDATES_02_HERO_PAIRS.md` & `design-candidates/heroes-rpg7/`**: 2D 모바일 RPG 표준 비율(`약 7등신`, `3:4`) 초기 캐릭터 10인 `[기본템 ↔ 레전더리]` 후보 이미지 20장 비교 시안
