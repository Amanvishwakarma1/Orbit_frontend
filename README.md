# Orbit Web Dashboard

Modern React + TypeScript + Vite web command dashboard for **Orbit**, compatible with the live MongoDB backend (`https://orbit-backend-j2rw.onrender.com/api`).

## Features
- **Telemetry Overview:** Active users, live 24h tracked devices, GPS-tagged photos, geofences, live Socket.IO status.
- **Live Fleet Radar:** Interactive Leaflet map of real-time locations with click-to-inspect and Route Replay links.
- **Route Replay:** Historical breadcrumb playback (`1x` / `2x` / `5x`), scrubber timeline, and distance calculations.
- **Tracking Sessions:** Daily Field vs Office session history table with filter by date.
- **Geo-Tagged Photo Gallery:** Filterable gallery with embedded Leaflet map pin modal, GPS coordinates/accuracy, and download/delete actions.
- **Geofence Zones, Users & Remote Settings:** Full admin control panel.

## Run Locally
```bash
npm install
npm run dev
```

## Production Build
```bash
npm run build
```
Built files are emitted to `dist/` (which is also synced into `../backend/public/` so `https://orbit-backend-j2rw.onrender.com/` serves this exact dashboard).
