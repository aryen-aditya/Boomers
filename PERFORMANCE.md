# Performance & Memory Budget

## Architecture
- **Code-Splitting**: `World3DView` is lazy-loaded via `React.lazy`, keeping the initial Lobby/Picker bundle compact.
- **Instancing & Shared Materials**: Stone path slabs, horizon silhouettes, clouds, trees, grass tufts, rocks, street lamps, floating diyas, and 14 wandering NPCs all use `THREE.InstancedMesh` with shared geometries and materials.
- **Light Budget**: 1 `HemisphereLight`, 1 shadow-casting `DirectionalLight` (following the player), and at most 4 real `PointLight`s dynamically assigned to the 4 nearest street lamps.
- **Dynamic Resolution Scaler**: Adjusts `renderer.setPixelRatio` (`0.6×`–`1.0×`) when rolling frame time exceeds `28 ms`.
- **Memory Disposal**: Every geometry, material, texture, `EffectComposer`, `PMREMGenerator`, `WebGLRenderTarget`, and DOM/window listener is explicitly disposed on unmount.

## Tier Budgets (65 × 156 World)

| Tier   | Target FPS       | Particles | Shadows | Post-Processing | Est. Draw Calls | Est. Triangles |
| ------ | ---------------- | --------- | ------- | --------------- | --------------- | -------------- |
| Low    | 30 fps (mobile)  | 300       | Off     | Off             | ~55–75          | ~65k           |
| Medium | 60 fps (laptop)  | 1,200     | 1024px  | SMAA + Bloom    | ~70–95          | ~95k           |
| High   | 60+ fps (desktop)| 3,000     | 2048px  | Full Pipeline   | ~80–110         | ~130k          |

All tiers stay well under the `< 150` draw calls, `< 400k` triangles, and `< 3 MB` added-assets budgets.
