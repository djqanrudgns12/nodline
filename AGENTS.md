# 노드라인 (Nodeline) — 에이전트 프로젝트 규칙

## 1. 자동 버저닝 정책 (ADR D-32 — 필수 준수)

이 프로젝트에서 게임 코드·UI·UX·규칙·도움말 등을 수정할 때는, **매 수정 작업마다 변경 성격을 먼저 분류하고 `node scripts/bump-version.js <major|minor|patch>`를 실행해 프로젝트 전역 12개 파일의 버전을 항상 맞는 자리로 자동 갱신**해야 한다.

### 자리별 분류 기준 (`MAJOR.MINOR.PATCH`)
1. **앞자리 (`MAJOR` → `X.0.0`, MINOR·PATCH `0` 초기화)**
   - 게임 핵심 규칙·구조의 대규모 개편, 대형 확장팩, 기존 세이브와 호환이 깨지는 수준의 대형 변경
   - 실행: `npm run bump:major` (또는 `node scripts/bump-version.js major`)
2. **중간자리 (`MINOR` → `x.Y.0`, PATCH 반드시 `0` 초기화)**
   - **원래 있던 시스템에서 무언가가 리워크(Rework)**될 때 (예: 삭제 모드 리워크 — 선로 직접 클릭 및 종점 방향 일괄 삭제) 또는 주요 기능·콘텐츠 개편 시
   - 실행: `npm run bump:minor` (또는 `node scripts/bump-version.js minor`)
3. **뒷자리 (`PATCH` → `x.y.Z`)**
   - 버그 수정, 핫픽스, 자잘한 UX/타이머/밸런스 수정, 도움말·안내 문구 보완 등 소규모 수정 시
   - 실행: `npm run bump:patch` (또는 `node scripts/bump-version.js patch`)
4. **버전 미변경 (예외)**
   - 버전 관리 정책·스크립트 자체의 추가/수정, 코드 변경 없는 빈 재배포 커밋, 에이전트 규칙/내부 메타 문서만 변경하는 경우

### 검증 절차
- 버전 변경 후 반드시 `node scripts/bump-version.js --check` (`npm run version:check`)로 모든 12개 파일의 버전 일치를 확인한다.
- 사용자에게 결과를 보고할 때 **분류 근거(MAJOR / MINOR / PATCH)와 변경된 버전(`이전 → 이후`)**을 함께 명시한다.
