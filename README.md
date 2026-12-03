# Window Journey

A mobile-first, browser-based train-window experience built with React, TypeScript, Three.js, and WebGL.

## Project principles

- Mobile Safari and Android Chrome are primary targets.
- Use Three.js WebGLRenderer, not a WebGPU-only renderer.
- Keep React UI state separate from the render loop.
- Build a shared journey state so Real 3D and Scenic views can use the same scenery, weather, and time settings.
- Prefer procedural scenery and reusable geometry over heavyweight assets.

## Development

```bash
npm install
npm run dev
```

## Build

```bash
npm run typecheck
npm run build
```

## Deployment

Designed for Cloudflare Pages:

- Build command: `npm run build`
- Output directory: `dist`
- Node.js: 22

## Reference

The MIT-licensed [Golden Line](https://github.com/StarKnightt/golden-line) project is used as a technical reference for procedural terrain, chunk streaming, lighting transitions, camera work, and synthesized ambience. Its WebGPU renderer is not copied; this project targets WebGL for broader mobile compatibility.
