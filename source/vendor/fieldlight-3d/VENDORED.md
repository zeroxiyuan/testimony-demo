# Vendored Fieldlight 3D

- Upstream: `E:\workplace\fieldlight-3d` · https://github.com/zeroxiyuan/fieldlight-3d
- Version: **0.7.0** (commit `fed22bc`, 2027-01-02)
- License: MIT (see `LICENSE`; upstream contributors)
- Contents: built ESM library only (`dist/fieldlight-3d.js`, `dist/fieldlight-3d-investigation.js`, `dist/fieldlight-3d.css`, `dist/chunks/*.js`, `dist/types/**`), plus upstream README/CREDITS/package metadata. Source, examples, tests and source maps are not vendored.
- Host compatibility patch: relative module specifiers in `dist/types/**/*.d.ts` got an explicit `.js` suffix so TypeScript `moduleResolution: nodenext` in《证词》 resolves the engine's declared types; runtime JS is untouched. (Upstream types target `moduleResolution: Bundler`.)
- Host production patch: the vendored `FieldlightRenderer` chunk sets `renderer.debug.checkShaderErrors = false`. Three r170 can throw `Cannot read properties of null (reading 'trim')` from `WebGLProgram.onFirstUse` when `gl.getProgramInfoLog()` returns null during a WebGL-context restore; shaders still link and render correctly. Keeps context-recovery console-error-free in《证词》.
- Consumed by《证词》via `"fieldlight-3d": "file:vendor/fieldlight-3d"`; see `src/v2/field-3d.ts`. The game uses the generic render core (`FieldlightRenderer`) and keeps its own five-room scene builders, 2D portraits, 3D interactables and F-key logic.
- To update: rebuild upstream (`npm run build`), copy the same dist files, bump the version note here and in THIRD_PARTY_NOTICES/CREDITS.
