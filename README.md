# Boomers — Co-op Explorer

A private-room, multiplayer 3D destination explorer built with React 18, Vite, TypeScript, Tailwind CSS v4, Three.js, `postprocessing`, and Firebase Realtime Database (with automatic local multi-tab `BroadcastChannel` + `localStorage` fallback).

## Features
- **4-Letter Private Room Lobby**: Create or join invite-only rooms (`/?room=CODE` pre-fill supported) with live crew presence, host failover, and 15s stale-player pruning.
- **22 Destinations Across 4 Regions**: Search and filter places with room-synced selection and configurable outbound links (currently Google Maps search).
- **Stylised 3D World**: Winding `65 × 156` scenic route, custom GLSL sky & water shaders, instanced biome vegetation & props, 9 hero landmark styles, toon-shaded player avatars, 14 instanced NPCs, minimap HUD, and PNG photo mode.
- **Group Spark Co-op Voting**: Walk up to numbered beacons (`E` / `Enter` or tap) to vote on group questions and unlock the destination CTA at 70%+ Group Spark.

## Running Locally
```bash
npm install
cp .env.example .env   # Optional: add VITE_FIREBASE_* keys for cross-device sync
npm run dev
```

## Testing & Production Build
```bash
npm test
npm run build
```
