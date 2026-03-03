# CATALYST Ramp-Up Planner — T8 Production Line

Interactive production planning dashboard for T8 line ramp-up visualization.

## Features
- Weekly & cumulative production charts for 6 SKUs (35ml / 60ml)
- Configurable ramp-up profiles (Aggressive / Normal / Extended)
- Independent start dates per size
- Refurbished molds capacity modeling (per size)
- December shutdown scenario
- Size & sterility type filters
- Light/Dark theme toggle
- Clickable legend filters

## Deploy to Vercel

1. Push this repo to GitHub
2. Go to [vercel.com](https://vercel.com) → New Project
3. Import the GitHub repo
4. Vercel auto-detects Vite — click **Deploy**
5. Done! Your dashboard is live.

## Local Development

```bash
npm install
npm run dev
```

## Tech Stack
- React 18
- Recharts
- Vite
- JetBrains Mono font
