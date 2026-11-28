# ANIVORA

**Your Anime. Your World.** — cinematic anime streaming, manga reading, AI discovery, and community.

## Local development

```bash
npm install
cp .env.example .env.local   # optional: add GEMINI_API_KEY and provider secrets
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Production build

```bash
npm run build    # Vite frontend → dist/ + Express API → api/index.js
npm start        # serves API + static dist on PORT (default 3000)
```

## Deploy on Vercel

1. Push this repo to GitHub.
2. Import the project in [Vercel](https://vercel.com/new).
3. Framework preset can stay **Other**. Build command: `npm run build`. Output directory: `dist`.
4. Add environment variables from `.env.example` (at minimum `APP_URL` = your Vercel URL). Optional: `GEMINI_API_KEY`, payment keys, streaming provider keys.
5. Deploy.

`vercel.json` routes `/api/*` to the bundled Express serverless function and serves the Vite SPA from `dist/`.

> **Watch Parties:** realtime WebSockets need a persistent Node process. They work with `npm start` on a VPS/Railway/etc. On Vercel serverless, party sockets are disabled; the rest of the app remains available.

## Stack

- React 19 + Vite 8 + Tailwind 4 + Motion
- Express API (AniList catalogue, entitlements, payments, AI companion)
- Firebase Auth + Firestore
- Vercel-ready static + serverless API bundle
