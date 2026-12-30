---
type: meta
---

## 규칙

- SwiftLaTeX(내장 엔진 `swiftlatexpdftex.js`·`.wasm`과 그 코드)는 이 리포에 넣지 않음: 빌드가 `src/pins.ts`의 고정값으로 받아 확인해 `main.js`에 넣고, 발행된 그대로 worker에서 돌림. 플러그인은 실행 중에 자기 일부를 받지 않음.

## 목록

- `src/`: 플러그인 코드 (명령, 설치된 LaTeX와 내장 엔진으로 빌드, 엔진 파일의 고정값).
- `e2e/`: 진짜 Obsidian에서 두 엔진으로 빌드해 보는 시험.
- `README.md`, `LICENSE`.
- `manifest.json`, `versions.json`: Obsidian 플러그인의 정보와 버전별 최소 Obsidian 버전.
- `package.json`, `package-lock.json`, `tsconfig.json`, `esbuild.config.mjs`, `eslint.config.mjs`: 빌드·검사 설정.
