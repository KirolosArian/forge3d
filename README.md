# Forge3D

AI platform that turns a single image into an interactive, downloadable 3D model (`GLB`, `OBJ`, `STL`).

## Stack

- **Framework**: Next.js (App Router) + TypeScript + Tailwind CSS
- **3D & Shaders**: Three.js, React Three Fiber, `@react-three/drei`, `@react-three/postprocessing`, custom GLSL shaders
- **Motion**: GSAP + ScrollTrigger, Lenis smooth scroll
- **Compute**: Ready for Modal GPU inference via `lib/engine.ts`

## Current Capabilities

- **Live**: Single Image to 3D reconstruction pipeline, Studio 3D Viewer (orbit, lighting presets, exposure, wireframe, turntable), GLB/OBJ/STL exporter.
- **Coming soon**: Text to 3D, AI Texturing, Auto Remesh, Auto Rigging.

## Local Development

1. Install dependencies:

```bash
npm install
```

2. Copy environment variables:

```bash
cp .env.example .env.local
```

3. Run the development server:

```bash
npm run dev
```

Open `http://localhost:3000`.

## Connecting Modal & Cloud Providers

All external provider environment variables are read centrally in `lib/providers.ts`.
All Modal 3D generation calls live in `lib/engine.ts` (look for the `TODO` comments marking where the Modal request payload and response JSON map).

Without `MODAL_ENDPOINT_URL` and `MODAL_API_KEY`, the UI clearly shows an **Engine offline** state. Without `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`, `/api/checkout` refuses to grant credits or upgrades.

## Deploying to Vercel

1. Push this repository to GitHub, GitLab, or Bitbucket.
2. Import the project in the [Vercel Dashboard](https://vercel.com/new).
3. Add your environment variables from `.env.example` under **Project Settings → Environment Variables**.
4. Leave the default Next.js build command (`npm run build`) and deploy.

## Showcase Model Credits

All showcase images in `public/showcase/` are listed in `public/showcase/showcase.json` and attributed on the `/credits` page (`<title> by <author>, <license>` with source links).
