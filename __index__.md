---
type: meta
---

latex-to-pdf에서 AI가 지킬 것과 목록. 사람이 읽는 설명: `README.md`.

- 고친 뒤 확인: `npm run check`. 릴리스 빌드: `npm run build`.
- SwiftLaTeX(내장 엔진 `swiftlatexpdftex.js`·`.wasm`과 그 코드)는 이 리포에 넣지 않음: 빌드가 `src/pins.ts`의 커밋과 SHA-256으로 받아 확인해 `main.js`에 넣고, 발행된 그대로 worker에서 돌림 (`src/builtin.ts`). 플러그인은 실행 중에 자기 일부를 받지 않음.
- 동작을 바꾸면 README의 그 설명과 「What was tried, and what was not」을 맞춤.
- 릴리스: `manifest.json`의 버전을 이름으로 한 태그를 push → GitHub Actions.

목록:

- `src/`: 플러그인 코드 (명령, 설치된 LaTeX와 내장 엔진으로 빌드, 엔진 파일의 고정값).
- `README.md`, `LICENSE`.
- `manifest.json`, `versions.json`: Obsidian 플러그인의 정보와 버전별 최소 Obsidian 버전.
- `package.json`, `package-lock.json`, `tsconfig.json`, `esbuild.config.mjs`, `eslint.config.mjs`: 빌드·검사 설정.
