# AGENTS.md — Project Architecture & Coding Guidelines

## 1. Project Overview
This is a client-side browser coding puzzle game built with **React**, **Phaser 4**, **TypeScript**, and **Vite**.
Players write JavaScript logic in an in-game **Monaco Editor** (e.g. an optional one-time `start()` sequence, an `update()` loop, `sleep()` pauses, and movement commands) to control a character inside a Phaser scene.

## 2. Tech Stack
- **Framework / UI:** React 19 (`src/App.tsx`, `src/Editor.tsx`, `src/LevelSelect.tsx`)
- **Code Editor:** Monaco Editor (`0.52.2`) loaded dynamically via jsDelivr CDN AMD loader in `src/Editor.tsx` (NO `@monaco-editor/react` npm dependency).
- **Game Engine:** Phaser 4 (`src/PhaserGame.tsx`, `src/game/`)
- **React <-> Phaser Bridge:** `EventBus` (`src/game/EventBus.ts`)
- **Styling & Fonts:** `public/style.css` (retrofuturistic palette + Space Grotesk / IBM Plex Mono loaded in `index.html`; Monaco keeps its default editor font).
- **Language & Build:** TypeScript + Vite (`vite/config.dev.mjs`, `vite/config.prod.mjs`)

## 3. Architecture & EventBus Protocol
- **React -> Phaser Events:**
  - `EventBus.emit('run-code', code: string)`: Sent when the player clicks Run.
  - `EventBus.emit('stop-code')`: Sent when the player clicks Stop or exits to Level Select.
  - `EventBus.emit('load-level', levelId: number)`: Sent when switching levels (Next Level, Level Select, or browser Back/Forward).
- **Phaser -> React Events:**
  - `EventBus.emit('code-started')`: Notifies React that compilation succeeded and execution has started (starts the run timer).
  - `EventBus.emit('code-stopped')`: Notifies React that execution was stopped (freezes the run timer).
  - `EventBus.emit('code-error', errorMsg: string)`: Stops execution, freezes the timer, and displays the error banner in React.
  - `EventBus.emit('level-complete', levelId: number)`: Sent when the player reaches the level goal; freezes the timer, records best completion time, and opens the Level Complete overlay.

### URL State & View Switching
- The active level and page are persisted in URL query parameters (`?level=<id>` and optional `page=levels`) via `getLevelIdFromUrl()`, `getPageFromUrl()`, and `setLevelIdInUrl()` in `src/game/Levels/levels.ts`.
- Both `Game.ts` and `App.tsx` initialize from the URL on load and stay synced on `popstate` (browser Back/Forward).
- When `page === 'levels'`, `#app` stays mounted with `display: none` so Phaser and Monaco preserve their instances and state across visits to `LevelSelect`.

### Player Code Lifecycle & Execution Model
1. **Compilation & Scope:**
   - The player writes standard JavaScript.
   - When Run is clicked, the code is compiled once inside a sandboxed factory function (`compilePlayerCode` in `src/game/CodeRunner.ts`).
   - Top-level variables (e.g. `let counter = 0;`) persist across ticks via JavaScript closure.
2. **Lifecycle Execution (`start` -> `update` + optional `signal`):**
   - **`start()` (Optional):** If defined, runs exactly once immediately on Run. If `start()` calls `sleep(ms)`, it blocks sequentially until complete before `update()` begins.
   - **`update()` (Optional/Loop):** Runs repeatedly on a fixed Phaser `TimerEvent` tick rate (every 100ms / 10 Hz).
   - **`signal()` (Optional):** Triggered on demand by pressing **Spacebar** (when the editor is not focused). Interrupts any active `start()`, `update()`, or sleeping `signal()`, stuns the robot for `500ms`, runs `signal()`, and enforces a `100ms` cooldown once the stun ends.
3. **`sleep(ms)` & Concurrency Control:**
   - `injectAsyncSleep` auto-converts `function` declarations and arrow helpers into `async` and prefixes `sleep(` and user helper calls with `await` (outside strings/comments) so players never need to write `async/await` manually.
   - `isUpdating` flag in `CodeRunner` prevents overlapping ticks while an `update()` is sleeping.
   - `currentRunId` / `currentExecId` tokens: Clicking Stop, restarting Run, or triggering `signal()` cancels pending `sleep()` timers immediately (`__EXECUTION_ABORTED__`) to prevent zombie callbacks from moving the character.
4. **Rendering & Kinematics:**
   - Canvas runs at `2048×1664` (`cameras.main.setZoom(1)`) scaled by CSS to fit `#game-container` so the 8-part cutout player rig and 64×64 tiles stay sharp.
   - Phaser's main `update()` loop runs at ~60 FPS and smoothly accelerates and decelerates horizontal velocity (`velocityX`, `accelerationX`, `decelerationX`, `maxSpeedX`).
   - Kinematics are strictly isolated to the X-axis so Y-axis gravity and jump mechanics remain completely independent.

## 4. Safety & Sandboxing Rules
When modifying or extending the player code runner:
- **Never execute player code on a backend server.** All execution must remain 100% client-side.
- **Global Shadowing & Strict Mode:** Shadow browser globals (`window`, `document`, `fetch`, `localStorage`, `eval`, `Function`, `globalThis`, `self`) as `undefined` in the `new Function()` parameter list. Keep an inner IIFE with `"use strict";` so undeclared variables cannot leak onto the global window object.
- **Infinite Loop Protection:** `injectLoopProtection` scans `while`, `for`, and `do...while` loops (including single-statement braceless loops and deeply nested condition parentheses). It resets a single top-level `let __loopCount = 0;` at the start of `start()` and `update()` so tick executions exceeding 10,000 iterations throw an error without breaking single-statement `if` blocks.
- **Error Handling:** Wrap compilation and tick execution in `try / catch` blocks. On error, stop timers immediately, reset the scene, and emit `code-error` to React to display a friendly message.

## 5. Adding New Robot Commands (Checklist for Teammates & AI)
Whenever you add a new command for the player (e.g. `jump()`, `canSeeEnemy()`, or utilities like `track()`):
1. **Implement in Game Scene / Character (`src/game/scenes/Game.ts` or `Robot.ts`):** Create the method that reads or mutates game state.
2. **Expose in `RobotAPI` (`src/game/CodeRunner.ts`):** Add the function signature to `RobotAPI` interface and pass it through `compilePlayerCode` into the sandbox arguments.
3. **Wire in `Game.ts`:** Bind the implementation to the API object passed into `new CodeRunner(this, api, ...)`.
4. **Editor Autocomplete & Hover (`src/Editor.tsx`):** Add the function signature and JSDoc comment into `gameApiDefs` inside `Editor.tsx`.
5. **Document in Player Guide (`EDITOR.md`):** Add a clear, beginner-friendly explanation and code example in plain English (avoid em dashes).

## 6. Code Style & Team Conventions
- Write all project code in strict **TypeScript** (avoid `any` where possible).
- Write clear, plain-English comments explaining non-obvious logic (especially regex transforms, closures, and Phaser-React event bridges) so all group members can easily follow the code.
- Prefer simple easy to read code over optimizing where it's not necessary.
- **Component Responsibilities:**
  - `src/App.tsx`: Main layout (`#app`), EventBus listeners, run timer (`M:SS.HH`), hover `(x, y)` + tile-type chips, Level Complete / Pause / Reset modals, in-editor Instructions (`?`) toggle, and URL-synced page switching.
  - `src/MainMenu.tsx` & `src/Instructions.tsx`: Main menu and top-level Instructions page (5-slide live Phaser gameplay walkthrough + collapsed full command reference).
  - `src/InstructionSlides.tsx` & `src/game/scenes/InstructionDemoScene.ts`: Interactive Prev/Next slide walkthrough mounting a real looping Phaser 4 demo scene (`Player`, `TilemapCollider`, `Raycaster`, `GlassPlatformManager`, `JumpPadManager`, `GameHUD`, `ParallaxBackground`) with smooth reset delays.
  - `src/LevelInstructions.tsx`: In-editor per-level Instructions panel (Levels 1–10) with a dropdown to review the current or any previous level. Each entry has a subtle `flavor` line, 1–3 `newThings` (`code` for typeable commands, `label` for mechanics), an optional `visual`, a collapsed `example`, one-at-a-time `hints`, and `stillUseful` reminders. Keep the tone understated and always say "the robot", never "your robot".
  - `src/InstructionVisuals.tsx`: Shared instruction visuals (`CodeExample`, `LifecycleTimeline`, `AngleCompass`, `LookVsFeel`) used by both instruction surfaces.
  - `src/LevelSelect.tsx`: Level select page rendering clickable cards for all entries in `LEVELS` (currently Levels 1–10).
  - `src/storage.tsx`: `localStorage` persistence hooks `useSavedCode` (`editor-code-lvl-<id>`) and `useBestTime` (`best-time-lvl-<id>`).
  - `src/game/CodeRunner.ts`: Sandboxing, code compilation, loop protection, `sleep` management, `signal()` interrupts, and the `start()` / `update()` tick loop.
  - `src/game/GameHUD.ts`: HUD display for tracked variables (configured with `resolution: 2`, `setScrollFactor(0)`, and pixel snapping to prevent blurriness).
  - `src/game/Levels/levels.ts`: Registry of 64x64 tileset definitions (`TILESETS`, e.g. `TilesetV1`), ordered level definitions (`LEVELS` 1–10 with fallback `spawn` and `starterCode`), and URL level/page helpers.
  - `src/game/LevelLoader.ts`: Preloads registered tilesets, loads Tiled JSON levels (exported with embedded tilesets), builds tilemap layers, configures solid collisions, extracts `spawn`, `goal`, `key`, and `door` objects, and sets physics/camera bounds.
  - `src/game/TilemapCollider.ts`: Multi-pass Arcade Physics collider (`WORLD_STEP`) resolving 45-degree floor ramps, solid tiles and closed doors, jump-through (`'one-way'` and `'glass'`) platforms, and 45-degree ceiling ramps.
  - `src/game/GlassPlatformManager.ts`: Breakable glass platform lifecycle (idle sheen, cracking FX, 500ms / jump-off shatter with falling shards, and reset).
  - `src/game/JumpPadManager.ts`: 4-part animated scissor-lift jump pads launching the player ~5 tiles upward.
  - `src/game/Raycaster.ts`: Grid DDA raycaster powering `detect(angle, type, maxDistance)`.
  - `src/game/Player.ts`: Player character entity, 8-part cutout rig, stun/sleep visuals, horizontal kinematics, Arcade Physics body, and movement controls.
  - `src/game/scenes/Game.ts`: Phaser scene initialization (from URL `?level=`), level loading (`loadLevel`), interactables, hover coordinate + type detection, RobotAPI wiring (`moveRight`, `moveLeft`, `stop`, `jump`, `detect`, `hasKey`, `getPosition`, `getSpeed`, `isTouching`, `track`), and event bridges.
  - `src/Editor.tsx`: Monaco editor integration, AMD CDN loading, autocomplete definitions, and hover providers.

## 7. Level & Tileset Conventions
- **Tiled Exports:** Export level maps as Tiled JSON into `src/game/Levels/` with **Embed Tileset** enabled (no external `.tsx` files).
- **64x64 Tileset Shapes:** Register each tileset in `TILESETS` (`src/game/Levels/levels.ts`) with `tileShapes` mapping 0-based local tile indices to `'solid'`, `'none'`, `'ramp-left'` (rising left-to-right), `'ramp-right'` (falling left-to-right), `'ceiling-ramp-left'`, `'ceiling-ramp-right'`, `'one-way'` (jump-through platforms), `'glass'` (breakable jump-through platforms), `'jump-pad'` (5-tile vertical spring pads), `'brittle'`, or `'danger'`.
- **Non-Colliding Layers, Spawn & Goal Objects:** Set a boolean custom layer property `collides: false` in Tiled for decorative tile layers. Place an object named `spawn` (or `player` / type `spawn`) to override the fallback spawn in `LEVELS`, and an object named or typed `goal` (point or rectangle) in a Tiled object layer to define the level completion trigger.