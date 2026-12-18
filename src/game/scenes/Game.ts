import * as Phaser from "phaser";
import { EventBus } from "../EventBus";
import { GameHUD } from "../GameHUD";
import { CodeRunner, RobotAPI } from "../CodeRunner";
import { Player } from "../Player";
import { LevelLoader, LoadedLevel } from "../LevelLoader";
import {
    getLevelDefinition,
    getLevelIdFromUrl,
    loadLevelMapData,
    TiledMapJson,
} from "../Levels/levels";
import { TilemapCollider } from "../TilemapCollider";
import { GlassPlatformManager } from "../GlassPlatformManager";
import { JumpPadManager } from "../JumpPadManager";
import { DetectObjectTarget, pixelsToUnits, Raycaster } from "../Raycaster";
import { ParallaxBackground } from "../ParallaxBackground";
import {
    destroyGoalTeleportBars,
    destroyLevelInteractables,
    DoorEntity,
    getHoveredTypesAt,
    isPlayerTouchingDangerTile,
    KeycardEntity,
    preloadWorldAssets,
    resetLevelInteractables,
    spawnGoalTeleportBars,
    spawnLevelInteractables,
    TeleportBeamBar,
    updateGoalTeleportBars,
    updateKeycardBob,
} from "../WorldHelpers";

// Constants for sfx
const DANGER_SFX = { key: "danger-sfx", path: "sound/Danger_hit.wav" };
const GOAL_SFX = { key: "goal-sfx", path: "sound/Goal_teleport.wav" };
const KEYCARD_SFX = { key: "keycard-sfx", path: "sound/Key_obtain.wav" };
const DOOR_UNLOCK_SFX = {
    key: "door-unlock-sfx",
    path: "sound/Door_unlock_open.wav",
};

export class Game extends Phaser.Scene {
    private player!: Player;
    private currentLevelId: number = 1;
    private currentLevel: LoadedLevel | null = null;
    private tilemapCollider: TilemapCollider | null = null;
    private glassPlatforms: GlassPlatformManager | null = null;
    private jumpPads: JumpPadManager | null = null;
    private goalMarker: Phaser.GameObjects.Image | null = null;
    private goalTeleportBars: TeleportBeamBar[] = [];
    private keycardEntities: KeycardEntity[] = [];
    private doorEntities: DoorEntity[] = [];
    private readonly doorOpenRangeX: number = 160;
    private readonly doorOpenRangeY: number = 128;
    private isSimulating: boolean = false;
    private isDying: boolean = false;
    private isResetting: boolean = false;
    private hasRunStarted: boolean = false;
    private deathTween: Phaser.Tweens.Tween | null = null;
    private resetTween: Phaser.Tweens.Tween | null = null;
    private introPanTween: Phaser.Tweens.Tween | null = null;
    private resetOverlay: Phaser.GameObjects.Image | null = null;
    private readonly deathFadeDurationMs: number = 900;
    private readonly resetSlideHalfDurationMs: number = 350;
    private readonly introPanSpeedPxPerSec: number = 360;
    private readonly introPanMinDurationMs: number = 1400;
    private readonly introPanMaxDurationMs: number = 4500;
    private readonly introPanDelayMs: number = 200;
    private readonly fallDeathMarginPx: number = 640;
    private isPaused: boolean = false;
    private resumeAsSimulating: boolean = false;
    private loadGeneration: number = 0;
    private isLoadingLevel: boolean = false;
    private pendingRunCode: string | null = null;

    // --- Sub-components ---
    private hud!: GameHUD;
    private codeRunner!: CodeRunner;
    private raycaster!: Raycaster;
    private parallaxBg: ParallaxBackground | null = null;

    constructor() {
        super("Game");
    }

    preload() {
        preloadWorldAssets(this);
        for (const sfx of [
            DANGER_SFX,
            GOAL_SFX,
            KEYCARD_SFX,
            DOOR_UNLOCK_SFX,
        ]) {
            if (!this.cache.audio.exists(sfx.key)) {
                this.load.audio(sfx.key, sfx.path);
            }
        }
    }

    create() {
        // Render 64x64 tiles at native 1x zoom on a 2048x1664 canvas (CSS scales to fit)
        // so the player rig and tiles stay sharp instead of downsampling to 1024x832.
        this.cameras.main?.setZoom?.(1);

        // 2-layer parallax background (far starry sky underneath, city skyline on top)
        this.parallaxBg = new ParallaxBackground(this);

        // Load initial level from URL query param (?level=...)
        this.currentLevelId = getLevelIdFromUrl();
        void this.loadLevel(this.currentLevelId);

        // Initialize HUD for tracked variables in top-right corner
        this.hud = new GameHUD(this);
        this.raycaster = new Raycaster(this);

        // Define the whitelisted API exposed to player code
        const api: RobotAPI = {
            moveRight: () => this.player.moveRight(),
            moveLeft: () => this.player.moveLeft(),
            stop: () => this.player.stopMoving(),
            jump: () => this.player.jump(),
            detect: (angle?: number, type?: string, maxDistance?: number) =>
                this.detect(angle, type, maxDistance),
            hasKey: () => Boolean(this.player?.hasKeycard),
            getPosition: () => this.getPlayerPosition(),
            getSpeed: () => this.getPlayerSpeed(),
            isTouching: (type?: string) => this.isPlayerTouching(type),
            track: (label: string, valueOrGetter?: any) =>
                this.hud.registerTrack(label, valueOrGetter),
        };

        // Initialize CodeRunner with scene, API, post-tick HUD refresh, sleep particle, signal stun callbacks, and fixed-step clock
        this.codeRunner = new CodeRunner(
            this,
            api,
            () => this.hud.evaluateTrackedVariables(),
            (isSleeping: boolean) => this.player?.setSleeping(isSleeping),
            (isStunned: boolean) => this.player?.setStunned(isStunned),
            true,
        );

        // --- Preview Camera Panning / Scrolling (active while frozen before Run) ---
        this.setupPreviewCameraControls();

        // --- Hover World Coordinate Readout ---
        this.setupHoverCoordTracking();

        // --- Spacebar Trigger for Optional signal() Function ---
        this.setupSignalControls();

        // --- Phaser <-> React Communication ---
        EventBus.on("run-code", this.handleRunCode, this);
        EventBus.on("stop-code", this.handleStopCode, this);
        EventBus.on("pause-code", this.handlePauseCode, this);
        EventBus.on("resume-code", this.handleResumeCode, this);
        EventBus.on("load-level", this.handleLoadLevel, this);
        EventBus.on("code-error", this.freezeSimulation, this);

        // Clean up when this scene is destroyed or restarted
        this.events.on(Phaser.Scenes.Events.SHUTDOWN, () => {
            EventBus.off("run-code", this.handleRunCode, this);
            EventBus.off("stop-code", this.handleStopCode, this);
            EventBus.off("pause-code", this.handlePauseCode, this);
            EventBus.off("resume-code", this.handleResumeCode, this);
            EventBus.off("load-level", this.handleLoadLevel, this);
            EventBus.off("code-error", this.freezeSimulation, this);
            this.handleStopCode(true);
            this.parallaxBg?.destroy();
            this.parallaxBg = null;
            this.raycaster?.destroy();
            this.tilemapCollider?.destroy();
            this.tilemapCollider = null;
            this.glassPlatforms?.destroy();
            this.glassPlatforms = null;
            this.jumpPads?.destroy();
            this.jumpPads = null;
            this.destroyLevelInteractables();
            this.destroyGoalTeleportEffect();
            this.goalMarker?.destroy();
            this.goalMarker = null;
            this.currentLevel?.destroy();
            this.currentLevel = null;
        });

        EventBus.emit("current-scene-ready", this);
    }

    /**
     * Loads a level by ID, spawns or repositions the player, and attaches tile/ramp collisions.
     */
    public async loadLevel(levelId: number): Promise<void> {
        const generation = ++this.loadGeneration;
        this.isLoadingLevel = true;
        this.pendingRunCode = null;
        EventBus.emit("level-loading", levelId);
        this.freezeSimulation();
        this.cancelDeathSequence();
        this.cancelResetTransition();
        this.cancelIntroPan();
        this.hasRunStarted = false;
        this.currentLevelId = levelId;
        this.raycaster?.clearVisuals();
        this.tilemapCollider?.destroy();
        this.tilemapCollider = null;
        this.glassPlatforms?.destroy();
        this.glassPlatforms = null;
        this.jumpPads?.destroy();
        this.jumpPads = null;
        this.destroyLevelInteractables();
        this.destroyGoalTeleportEffect();
        this.goalMarker?.destroy();
        this.goalMarker = null;
        this.currentLevel?.destroy();
        this.currentLevel = null;

        let mapData: TiledMapJson;
        try {
            mapData = await loadLevelMapData(levelId);
        } catch (err) {
            if (generation === this.loadGeneration && this.sys.isActive()) {
                this.isLoadingLevel = false;
                this.pendingRunCode = null;
                EventBus.emit("level-ready", levelId);
                const msg = err instanceof Error ? err.message : String(err);
                EventBus.emit(
                    "code-error",
                    `Failed to load Level ${levelId}: ${msg}`,
                );
            }
            return;
        }

        // Check generation before instantiating so stale loads cannot mutate shared physics/camera bounds
        if (generation !== this.loadGeneration || !this.sys.isActive()) {
            return;
        }

        const definition = getLevelDefinition(levelId);
        const loaded = LevelLoader.loadDefinition(
            this,
            { ...definition, mapData },
            `level-map-${levelId}`,
        );
        this.currentLevel = loaded;

        if (loaded.goal) {
            this.goalMarker = this.add
                .image(loaded.goal.x, loaded.goal.y, "goal-teleport")
                .setOrigin(0.5, 0.5)
                .setScale(2)
                .setDepth(5);
            this.spawnGoalTeleportEffect(loaded.goal.x, loaded.goal.y);
        }

        if (!this.player) {
            this.player = new Player(this, loaded.spawn.x, loaded.spawn.y);
            this.player.setDepth(10);
        } else {
            this.player.setSpawnPosition(loaded.spawn.x, loaded.spawn.y);
            this.player.reset();
        }

        this.glassPlatforms = new GlassPlatformManager(this, loaded);
        this.jumpPads = new JumpPadManager(this, loaded);
        this.tilemapCollider = new TilemapCollider(
            this,
            this.player,
            loaded,
            () =>
                this.doorEntities.filter((d) => !d.isOpen).map((d) => d.sprite),
            {
                onGlassContact: (tiles, playerCenterX) =>
                    this.glassPlatforms?.notifySteppedOn(tiles, playerCenterX),
                onJumpOff: () => this.glassPlatforms?.notifyJumpOff(),
            },
        );
        this.spawnLevelInteractables(loaded);
        this.cameras.main.centerOn(loaded.spawn.x, loaded.spawn.y);

        // Keep player and game logic frozen until Run is pressed
        this.freezeSimulation();

        // Sync parallax background bounds and initial scroll position with the loaded level
        this.parallaxBg?.configureForCamera();

        this.isLoadingLevel = false;
        EventBus.emit("level-ready", levelId);

        // If Run was pressed while the level JSON was still loading, start it now
        if (this.pendingRunCode !== null) {
            const queuedCode = this.pendingRunCode;
            this.pendingRunCode = null;
            this.handleRunCode(queuedCode);
            return;
        }

        // Play a one-time overview camera pan across the level
        this.playLevelIntroPan(loaded.spawn);
    }

    /**
     * Plays a one-time smooth camera pan when a level loads:
     * - Horizontal levels: scrolls smoothly from right to left.
     * - Vertical levels: scrolls smoothly from top to bottom.
     * Automatically cancels if the user scrolls/drags, runs code, or switches levels.
     */
    private playLevelIntroPan(spawn: { x: number; y: number }): void {
        this.cancelIntroPan();

        const cam = this.cameras?.main;
        if (!cam || typeof cam.getBounds !== "function" || !this.tweens?.add) {
            return;
        }

        const bounds = cam.getBounds();
        const zoom = cam.zoom || 1;
        const halfW = cam.width * 0.5;
        const halfH = cam.height * 0.5;
        const displayHalfW = (cam.width / zoom) * 0.5;
        const displayHalfH = (cam.height / zoom) * 0.5;

        const minScrollX = bounds.x - halfW + displayHalfW;
        const maxScrollX = Math.max(
            minScrollX,
            bounds.right - halfW - displayHalfW,
        );
        const minScrollY = bounds.y - halfH + displayHalfH;
        const maxScrollY = Math.max(
            minScrollY,
            bounds.bottom - halfH - displayHalfH,
        );

        const scrollRangeX = maxScrollX - minScrollX;
        const scrollRangeY = maxScrollY - minScrollY;

        if (scrollRangeX <= 0 && scrollRangeY <= 0) {
            return;
        }

        const isHorizontal = scrollRangeX > 0 && scrollRangeX >= scrollRangeY;
        const distance = isHorizontal ? scrollRangeX : scrollRangeY;
        const duration = Phaser.Math.Clamp(
            Math.round((distance / this.introPanSpeedPxPerSec) * 1000),
            this.introPanMinDurationMs,
            this.introPanMaxDurationMs,
        );

        if (isHorizontal) {
            const targetY = Phaser.Math.Clamp(
                spawn.y - halfH,
                minScrollY,
                maxScrollY,
            );
            cam.scrollX = maxScrollX;
            cam.scrollY = targetY;

            this.introPanTween = this.tweens.add({
                targets: cam,
                scrollX: minScrollX,
                duration,
                delay: this.introPanDelayMs,
                ease: "Sine.easeInOut",
                onComplete: () => {
                    this.introPanTween = null;
                },
            });
        } else {
            const targetX = Phaser.Math.Clamp(
                spawn.x - halfW,
                minScrollX,
                maxScrollX,
            );
            cam.scrollX = targetX;
            cam.scrollY = minScrollY;

            this.introPanTween = this.tweens.add({
                targets: cam,
                scrollY: maxScrollY,
                duration,
                delay: this.introPanDelayMs,
                ease: "Sine.easeInOut",
                onComplete: () => {
                    this.introPanTween = null;
                },
            });
        }
    }

    private cancelIntroPan(): void {
        if (this.introPanTween) {
            this.introPanTween.stop();
            this.introPanTween = null;
        }
    }

    /**
     * Enables mouse-wheel scrolling and click-drag panning across the level
     * while the simulation is frozen before Run is pressed.
     */
    private setupPreviewCameraControls(): void {
        let isDragging = false;
        let lastPointerX = 0;
        let lastPointerY = 0;

        this.input.on(
            "wheel",
            (
                _pointer: Phaser.Input.Pointer,
                _currentlyOver: Phaser.GameObjects.GameObject[],
                deltaX: number,
                deltaY: number,
            ) => {
                if (
                    this.isSimulating ||
                    this.isDying ||
                    this.isResetting ||
                    this.introPanTween
                ) {
                    return;
                }

                const cam = this.cameras.main;
                const wheelScale = 2;
                const zoom = cam.zoom || 1;
                const scaledX = (deltaX * wheelScale) / zoom;
                const scaledY = (deltaY * wheelScale) / zoom;

                const bounds = cam.getBounds();
                const displayWidth = cam.width / zoom;
                const displayHeight = cam.height / zoom;
                const canScrollY = bounds.height > displayHeight;
                const canScrollX = bounds.width > displayWidth;

                if (canScrollY) {
                    this.scrollCameraBy(scaledX, scaledY);
                } else if (canScrollX) {
                    // For horizontal-only levels, map vertical mouse wheel to horizontal scroll
                    this.scrollCameraBy(scaledX !== 0 ? scaledX : scaledY, 0);
                }
            },
        );

        this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
            if (
                this.isSimulating ||
                this.isDying ||
                this.isResetting ||
                this.introPanTween
            ) {
                return;
            }
            isDragging = true;
            lastPointerX = pointer.x;
            lastPointerY = pointer.y;
        });

        this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
            if (
                !isDragging ||
                this.isSimulating ||
                this.isDying ||
                this.isResetting ||
                this.introPanTween ||
                !pointer.isDown
            ) {
                isDragging = false;
                return;
            }
            const zoom = this.cameras.main.zoom || 1;
            const dx = (lastPointerX - pointer.x) / zoom;
            const dy = (lastPointerY - pointer.y) / zoom;
            lastPointerX = pointer.x;
            lastPointerY = pointer.y;
            this.scrollCameraBy(dx, dy);
        });

        this.input.on("pointerup", () => {
            isDragging = false;
        });
    }

    /**
     * Tracks the pointer's world coordinates and hovered object/tile types inside
     * the game canvas and emits them to React for the footer readout.
     */
    private setupHoverCoordTracking(): void {
        let lastX: number | null = null;
        let lastY: number | null = null;
        let lastTypesKey: string = "";

        // Keep Phaser's cached canvas bounds in sync with CSS scaling on window resize
        const onWindowResize = () => {
            this.scale.updateBounds();
        };
        window.addEventListener("resize", onWindowResize);
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
            window.removeEventListener("resize", onWindowResize);
        });

        this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
            const worldPoint = this.cameras.main.getWorldPoint(
                pointer.x,
                pointer.y,
            );
            const tileW = this.currentLevel?.map.tileWidth ?? 64;
            const tileH = this.currentLevel?.map.tileHeight ?? 64;
            const mapHeight =
                this.currentLevel?.map.heightInPixels ?? this.scale.height;
            const x = Math.round(pixelsToUnits(worldPoint.x, tileW));
            const y = Math.round(
                pixelsToUnits(mapHeight - worldPoint.y, tileH),
            );
            const types = this.getHoveredTypes(worldPoint.x, worldPoint.y);
            const typesKey = types.join(",");
            if (x !== lastX || y !== lastY || typesKey !== lastTypesKey) {
                lastX = x;
                lastY = y;
                lastTypesKey = typesKey;
                EventBus.emit("pointer-coords", { x, y, types });
            }
        });

        this.input.on("gameout", () => {
            if (lastX !== null || lastY !== null || lastTypesKey !== "") {
                lastX = null;
                lastY = null;
                lastTypesKey = "";
                EventBus.emit("pointer-coords", null);
            }
        });
    }

    /**
     * Returns the detect() target type(s) under the given world pixel position.
     */
    private getHoveredTypes(worldX: number, worldY: number): string[] {
        return getHoveredTypesAt(
            this.currentLevel,
            worldX,
            worldY,
            this.goalMarker,
            this.keycardEntities,
            this.doorEntities,
        );
    }

    /**
     * Listens for Spacebar presses during an active run to trigger the player's
     * optional signal() function, ignoring keypresses while typing in the code editor.
     */
    private setupSignalControls(): void {
        if (typeof window === "undefined") return;

        const isEditableTarget = (el: EventTarget | null): boolean => {
            if (
                !el ||
                typeof HTMLElement === "undefined" ||
                !(el instanceof HTMLElement)
            ) {
                return false;
            }
            return (
                el.tagName === "TEXTAREA" ||
                el.tagName === "INPUT" ||
                el.isContentEditable ||
                Boolean(el.closest?.(".monaco-editor"))
            );
        };

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.code !== "Space" && event.key !== " ") return;
            if (event.repeat) return;
            if (
                !this.isSimulating ||
                this.isPaused ||
                this.isDying ||
                this.isResetting
            ) {
                return;
            }
            if (
                isEditableTarget(event.target) ||
                isEditableTarget(document.activeElement)
            ) {
                return;
            }
            if (!this.codeRunner?.hasSignal()) {
                return;
            }

            event.preventDefault();
            void this.codeRunner.triggerSignal();
        };

        window.addEventListener("keydown", onKeyDown);
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
            window.removeEventListener("keydown", onKeyDown);
        });
    }

    private scrollCameraBy(dx: number, dy: number): void {
        const cam = this.cameras.main;
        const bounds = cam.getBounds();
        const zoom = cam.zoom || 1;
        const halfW = cam.width * 0.5;
        const halfH = cam.height * 0.5;
        const displayHalfW = (cam.width / zoom) * 0.5;
        const displayHalfH = (cam.height / zoom) * 0.5;

        const minScrollX = bounds.x - halfW + displayHalfW;
        const maxScrollX = Math.max(
            minScrollX,
            bounds.right - halfW - displayHalfW,
        );
        const minScrollY = bounds.y - halfH + displayHalfH;
        const maxScrollY = Math.max(
            minScrollY,
            bounds.bottom - halfH - displayHalfH,
        );

        cam.scrollX = Phaser.Math.Clamp(
            cam.scrollX + dx,
            minScrollX,
            maxScrollX,
        );
        cam.scrollY = Phaser.Math.Clamp(
            cam.scrollY + dy,
            minScrollY,
            maxScrollY,
        );
    }

    private followPlayerCamera(): void {
        const cam = this.cameras.main;
        cam.centerOn(this.player.x, this.player.y);
        cam.startFollow(this.player, true, 0.12, 0.06);
        cam.setDeadzone(360, 360);
        this.parallaxBg?.update();
    }

    /**
     * Phaser's internal render & physics loop running at ~60fps.
     * Frozen until Run is pressed; delegates player kinematics to Player.update()
     * and advances CodeRunner's simulation clock with the same frame delta.
     */
    update(time: number, delta: number) {
        this.parallaxBg?.update();
        updateKeycardBob(this.keycardEntities, time);
        if (!this.isPaused) {
            updateGoalTeleportBars(this.goalTeleportBars, delta);
        }
        this.glassPlatforms?.update(delta, this.isSimulating, this.isPaused);
        this.jumpPads?.update(delta, this.isPaused);
        if (!this.isSimulating || !this.player) return;
        this.player.update(delta);
        this.jumpPads?.checkPlayerLaunch(this.player);
        this.codeRunner?.stepClock?.(Math.min(delta, 50));
        this.checkKeycardPickups();
        this.updateDoors();
        if (this.checkDangerTouched()) return;
        if (this.checkFallenOffMap()) return;
        this.checkGoalReached();
    }

    /**
     * Spawns thin wide opaque blue bars that rise continuously from the teleporter base.
     */
    private spawnGoalTeleportEffect(goalX: number, goalY: number): void {
        this.destroyGoalTeleportEffect();
        this.goalTeleportBars = spawnGoalTeleportBars(this, goalX, goalY);
    }

    private destroyGoalTeleportEffect(): void {
        destroyGoalTeleportBars(this.goalTeleportBars);
        this.goalTeleportBars = [];
    }

    private spawnLevelInteractables(loaded: LoadedLevel): void {
        const spawned = spawnLevelInteractables(this, this.player, loaded);
        this.keycardEntities = spawned.keycards;
        this.doorEntities = spawned.doors;
    }

    private destroyLevelInteractables(): void {
        destroyLevelInteractables(this.keycardEntities, this.doorEntities);
        this.keycardEntities = [];
        this.doorEntities = [];
    }

    private resetLevelInteractables(): void {
        resetLevelInteractables(this.keycardEntities, this.doorEntities);
    }

    private checkKeycardPickups(): void {
        if (!this.player || this.keycardEntities.length === 0) return;

        const playerBounds = this.player.getBounds();
        for (const kc of this.keycardEntities) {
            if (kc.collected) continue;
            const keyBounds = kc.sprite.getBounds();
            if (
                Phaser.Geom.Intersects.RectangleToRectangle(
                    playerBounds,
                    keyBounds,
                )
            ) {
                kc.collected = true;
                kc.sprite.setVisible(false);
                this.player.setHasKeycard(true);
                this.playSfx(KEYCARD_SFX.key, 0.3);
            }
        }
    }

    private updateDoors(): void {
        if (
            !this.player ||
            !this.player.hasKeycard ||
            this.doorEntities.length === 0
        ) {
            return;
        }

        for (const door of this.doorEntities) {
            if (door.isOpen) continue;

            const dx = Math.abs(this.player.x - door.sprite.x);
            const dy = Math.abs(this.player.y - door.sprite.y);
            if (dx <= this.doorOpenRangeX && dy <= this.doorOpenRangeY) {
                door.isOpen = true;
                door.sprite.setTexture("door-open");
                const body = door.sprite
                    .body as Phaser.Physics.Arcade.StaticBody | null;
                if (body) {
                    body.enable = false;
                }
                this.player.setHasKeycard(false);
                this.playSfx(DOOR_UNLOCK_SFX.key);
                break;
            }
        }
    }

    private detect(
        angle: number = 0,
        type: string = "any",
        maxDistance?: number,
    ): number | boolean | undefined {
        if (!this.player || !this.currentLevel || !this.raycaster) {
            return maxDistance !== undefined ? false : undefined;
        }

        const objects: DetectObjectTarget[] = [];
        if (this.goalMarker) {
            const bounds = this.goalMarker.getBounds();
            objects.push({
                type: "goal",
                x: bounds.x,
                y: bounds.y,
                width: bounds.width,
                height: bounds.height,
            });
        }

        for (const kc of this.keycardEntities) {
            if (kc.collected) continue;
            const bounds = kc.sprite.getBounds();
            objects.push({
                type: "key",
                x: bounds.x,
                y: bounds.y,
                width: bounds.width,
                height: bounds.height,
            });
        }

        for (const door of this.doorEntities) {
            if (door.isOpen) continue;
            const bounds = door.sprite.getBounds();
            objects.push({
                type: "door",
                x: bounds.x,
                y: bounds.y,
                width: bounds.width,
                height: bounds.height,
            });
        }

        return this.raycaster.detect(
            this.player.x,
            this.player.y,
            this.currentLevel,
            objects,
            angle,
            type,
            maxDistance,
        );
    }

    /**
     * Returns the player's current position in player-facing units (1 tile = 10 units),
     * matching the bottom-bar hover coordinates (origin at bottom-left of the level).
     */
    private getPlayerPosition(): { x: number; y: number } {
        if (!this.player) {
            return { x: 0, y: 0 };
        }
        const tileW = this.currentLevel?.map.tileWidth ?? 64;
        const tileH = this.currentLevel?.map.tileHeight ?? 64;
        const mapHeight =
            this.currentLevel?.map.heightInPixels ?? this.scale.height;
        return {
            x: Math.round(pixelsToUnits(this.player.x, tileW)),
            y: Math.round(pixelsToUnits(mapHeight - this.player.y, tileH)),
        };
    }

    /**
     * Returns the player's current velocity in units per second (1 tile = 10 units),
     * with +x right and +y up.
     */
    private getPlayerSpeed(): { x: number; y: number } {
        const body = this.player?.body as Phaser.Physics.Arcade.Body | null;
        if (!body) {
            return { x: 0, y: 0 };
        }
        const tileW = this.currentLevel?.map.tileWidth ?? 64;
        const tileH = this.currentLevel?.map.tileHeight ?? 64;
        return {
            x: Math.round(pixelsToUnits(body.velocity.x, tileW)),
            y: Math.round(pixelsToUnits(-body.velocity.y, tileH)),
        };
    }

    /**
     * Checks whether the player is currently touching a surface of the given type:
     * 'ground' (default), 'wall', 'left', 'right', 'ceiling', 'platform', 'glass', or 'any'.
     */
    private isPlayerTouching(type: string = "ground"): boolean {
        const body = this.player?.body as Phaser.Physics.Arcade.Body | null;
        if (!body) {
            return false;
        }

        const normalized =
            typeof type === "string" && type.trim() !== ""
                ? type.trim().toLowerCase()
                : "ground";

        const onGround = body.blocked.down || body.touching.down;
        const onLeft = body.blocked.left || body.touching.left;
        const onRight = body.blocked.right || body.touching.right;
        const onCeiling = body.blocked.up || body.touching.up;

        switch (normalized) {
            case "ground":
                return onGround;
            case "wall":
                return onLeft || onRight;
            case "left":
                return onLeft;
            case "right":
                return onRight;
            case "ceiling":
                return onCeiling;
            case "any":
                return onGround || onLeft || onRight || onCeiling;
            case "platform":
            case "glass": {
                if (!onGround || !this.currentLevel) return false;
                const { oneWayGids, glassGids, collidingLayers } =
                    this.currentLevel;
                for (const layer of collidingLayers) {
                    const tiles = layer.getTilesWithinWorldXY(
                        body.position.x + 2,
                        body.bottom - 2,
                        Math.max(1, body.width - 4),
                        6,
                        { isNotEmpty: true },
                    );
                    for (const tile of tiles) {
                        if (Math.abs(body.bottom - tile.getTop()) > 4) continue;
                        const isGlass =
                            glassGids?.has(tile.index) &&
                            tile.visible !== false;
                        const isOneWay = oneWayGids?.has(tile.index);
                        if (normalized === "glass" && isGlass) return true;
                        if (normalized === "platform" && (isOneWay || isGlass))
                            return true;
                    }
                }
                return false;
            }
            default:
                return false;
        }
    }

    /**
     * Checks whether the player's hitbox overlaps any 'danger' tile on a colliding layer.
     */
    private isTouchingDangerTile(): boolean {
        return isPlayerTouchingDangerTile(this.player, this.currentLevel);
    }

    private checkDangerTouched(): boolean {
        if (!this.isSimulating || this.isDying) return false;
        if (!this.isTouchingDangerTile()) return false;

        this.triggerPlayerDeath();
        return true;
    }

    /**
     * Returns the world Y threshold below which the player is considered
     * to have fallen far off the map, or null if level bounds are unavailable.
     */
    private getFallDeathY(): number | null {
        const mapBottom =
            this.currentLevel?.map?.heightInPixels ??
            this.physics?.world?.bounds?.bottom;
        if (typeof mapBottom !== "number") {
            return null;
        }

        const cameraBottom = this.cameras?.main?.getBounds?.()?.bottom;
        const bottomEdge =
            typeof cameraBottom === "number"
                ? Math.max(mapBottom, cameraBottom)
                : mapBottom;

        return bottomEdge + this.fallDeathMarginPx;
    }

    private checkFallenOffMap(): boolean {
        if (!this.isSimulating || this.isDying) return false;
        const fallDeathY = this.getFallDeathY();
        if (fallDeathY === null || this.player.y <= fallDeathY) return false;

        this.triggerPlayerDeath(true);
        return true;
    }

    /**
     * Kills the player (e.g. on touching a danger tile or falling off the map),
     * optionally fades the sprite out, and smoothly resets the level with a
     * sliding black fade once finished.
     */
    private triggerPlayerDeath(skipFade: boolean = false): void {
        this.isDying = true;
        this.playSfx(DANGER_SFX.key);
        this.codeRunner.stop();
        this.player.stopMoving();
        this.player.setVelocity(0, 0);
        this.freezeSimulation();

        const completeDeathReset = () => {
            this.resetSceneState();
            EventBus.emit("code-stopped");
        };

        if (!skipFade && this.tweens?.add) {
            this.deathTween = this.tweens.add({
                targets: this.player,
                alpha: 0,
                duration: this.deathFadeDurationMs,
                ease: "Linear",
                onUpdate: () => {
                    this.player.syncHeldKeycardAlpha?.();
                },
                onComplete: () => {
                    if (!this.isDying) return;
                    this.deathTween = null;
                    this.isDying = false;
                    this.playResetSlideTransition(completeDeathReset);
                },
            });
        } else {
            this.isDying = false;
            this.playResetSlideTransition(completeDeathReset);
        }
    }

    private cancelDeathSequence(): void {
        if (this.deathTween) {
            this.deathTween.stop();
            this.deathTween = null;
        }
        this.isDying = false;
    }

    /**
     * Generates (once) a horizontal black gradient texture with soft feathered edges
     * and a full-viewport solid black middle, so sliding it across the screen fades
     * smoothly to black and back out while hiding the camera and spawn reset snap.
     */
    private ensureResetFadeTexture(
        viewWidth: number,
        feather: number,
    ): string | null {
        if (!this.textures?.exists || !this.textures?.createCanvas) {
            return null;
        }

        const totalWidth = viewWidth + feather * 2;
        const textureKey = `reset-black-slide-${totalWidth}`;
        if (this.textures.exists(textureKey)) {
            return textureKey;
        }

        const canvasTex = this.textures.createCanvas(textureKey, totalWidth, 2);
        if (!canvasTex) {
            return null;
        }

        const ctx = canvasTex.getContext();
        const gradient = ctx.createLinearGradient(0, 0, totalWidth, 0);
        const leftStop = feather / totalWidth;
        const rightStop = (feather + viewWidth) / totalWidth;

        gradient.addColorStop(0, "rgba(0, 0, 0, 0)");
        gradient.addColorStop(leftStop, "rgba(0, 0, 0, 1)");
        gradient.addColorStop(rightStop, "rgba(0, 0, 0, 1)");
        gradient.addColorStop(1, "rgba(0, 0, 0, 0)");

        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, totalWidth, 2);
        canvasTex.refresh();

        return textureKey;
    }

    /**
     * Slides a feathered black fade across the viewport from left to right.
     * Invokes `onMidpointReset` once the viewport is completely black, then
     * continues sliding out to the right to reveal the reset level.
     */
    private playResetSlideTransition(onMidpointReset: () => void): void {
        this.cancelResetTransition();

        const baseWidth = this.scale?.width || 1024;
        const baseHeight = this.scale?.height || 832;
        const zoom = this.cameras?.main?.zoom || 1;
        const viewWidth = baseWidth / zoom;
        const viewHeight = baseHeight / zoom;
        const offsetX = (baseWidth - viewWidth) / 2;
        const offsetY = (baseHeight - viewHeight) / 2;
        const feather = Math.round(viewWidth * 0.25);
        const totalWidth = viewWidth + feather * 2;
        const textureKey = this.ensureResetFadeTexture(viewWidth, feather);

        if (!textureKey || !this.add?.image || !this.tweens?.add) {
            onMidpointReset();
            return;
        }

        const startX = offsetX - totalWidth;
        const midX = offsetX - feather;
        const endX = offsetX + viewWidth;

        const overlay = this.add
            .image(startX, offsetY, textureKey)
            .setOrigin(0, 0)
            .setDisplaySize(totalWidth, viewHeight)
            .setScrollFactor(0)
            .setDepth(1000);

        this.resetOverlay = overlay;
        this.isResetting = true;

        // Phase 1: Slide feathered black curtain in from left until screen is 100% black
        this.resetTween = this.tweens.add({
            targets: overlay,
            x: midX,
            duration: this.resetSlideHalfDurationMs,
            ease: "Quad.easeIn",
            onComplete: () => {
                if (!this.isResetting || this.resetOverlay !== overlay) return;

                onMidpointReset();

                // Phase 2: Continue sliding out to the right to smoothly reveal the reset level
                this.resetTween = this.tweens.add({
                    targets: overlay,
                    x: endX,
                    duration: this.resetSlideHalfDurationMs,
                    ease: "Quad.easeOut",
                    onComplete: () => {
                        if (this.resetOverlay !== overlay) return;
                        this.cancelResetTransition();
                    },
                });
            },
        });
    }

    private cancelResetTransition(): void {
        if (this.resetTween) {
            this.resetTween.stop();
            this.resetTween = null;
        }
        if (this.resetOverlay) {
            this.resetOverlay.destroy();
            this.resetOverlay = null;
        }
        this.isResetting = false;
    }

    private resetSceneState(): void {
        this.hasRunStarted = false;
        this.raycaster?.clearVisuals();
        this.tilemapCollider?.reset();
        this.glassPlatforms?.reset();
        this.jumpPads?.reset();
        this.resetLevelInteractables();
        this.hud?.reset();
        if (this.player) {
            this.player.reset();
            this.cameras.main.centerOn(this.player.x, this.player.y);
        }
        this.parallaxBg?.update();
    }

    private checkGoalReached(): void {
        if (!this.isSimulating || !this.goalMarker) return;

        const playerBounds = this.player.getBounds();
        const goalBounds = this.goalMarker.getBounds();
        if (
            !Phaser.Geom.Intersects.RectangleToRectangle(
                playerBounds,
                goalBounds,
            )
        ) {
            return;
        }

        this.playSfx(GOAL_SFX.key);
        this.codeRunner.stop();
        this.player.stopMoving();
        this.player.setVelocity(0, 0);
        this.freezeSimulation();
        EventBus.emit("code-stopped");
        EventBus.emit("level-complete", this.currentLevelId);
    }

    private freezeSimulation() {
        this.isSimulating = false;
        this.physics.pause();
        this.cameras.main.stopFollow();
    }

    private resumeSimulation() {
        this.isSimulating = true;
        this.physics.resume();
        this.followPlayerCamera();
    }

    private handleRunCode(rawCode: string) {
        if (this.isPaused) return;
        if (this.isLoadingLevel) {
            this.pendingRunCode = rawCode;
            return;
        }
        if (!this.currentLevel || !this.player) return;
        this.cancelDeathSequence();
        this.cancelResetTransition();
        this.cancelIntroPan();
        this.hasRunStarted = true;
        this.codeRunner.stop();
        this.raycaster?.clearVisuals();
        this.tilemapCollider?.reset();
        this.glassPlatforms?.reset();
        this.jumpPads?.reset();
        this.resetLevelInteractables();
        this.player.reset();
        this.hud.reset();
        // Reset Phaser's leftover physics step accumulator (_elapsed) so runs start at 0ms phase
        const worldWithElapsed = this.physics?.world as unknown as {
            _elapsed?: number;
        } | null;
        if (worldWithElapsed && typeof worldWithElapsed._elapsed === "number") {
            worldWithElapsed._elapsed = 0;
        }
        this.resumeSimulation();
        this.codeRunner.run(rawCode);
    }

    private handleStopCode(skipTransition: boolean = false) {
        this.pendingRunCode = null;
        const shouldAnimate =
            !skipTransition &&
            !this.isResetting &&
            (this.hasRunStarted || this.isDying);
        this.cancelDeathSequence();
        this.cancelResetTransition();
        this.cancelIntroPan();
        this.isPaused = false;
        this.resumeAsSimulating = false;
        this.time.paused = false;
        this.codeRunner.stop();
        this.freezeSimulation();
        EventBus.emit("code-stopped");

        if (shouldAnimate) {
            this.playResetSlideTransition(() => this.resetSceneState());
        } else {
            this.resetSceneState();
        }
    }

    private handlePauseCode() {
        this.isPaused = true;
        this.resumeAsSimulating = this.isSimulating;
        this.isSimulating = false;
        this.physics.pause();
        this.time.paused = true;
        this.deathTween?.pause();
        this.resetTween?.pause();
        this.introPanTween?.pause();
        this.cameras.main.stopFollow();
    }

    private handleResumeCode() {
        this.isPaused = false;
        this.time.paused = false;
        if (this.isDying) {
            this.deathTween?.resume();
        } else if (this.isResetting) {
            this.resetTween?.resume();
        } else if (this.introPanTween) {
            this.introPanTween.resume();
        } else if (this.resumeAsSimulating) {
            this.isSimulating = true;
            this.physics.resume();
            this.followPlayerCamera();
        } else {
            this.freezeSimulation();
        }
    }

    private handleLoadLevel(levelId: number) {
        this.cancelDeathSequence();
        this.cancelResetTransition();
        this.cancelIntroPan();
        this.hasRunStarted = false;
        this.isPaused = false;
        this.resumeAsSimulating = false;
        this.time.paused = false;
        this.codeRunner.stop();
        this.hud.reset();
        void this.loadLevel(levelId);
        EventBus.emit("code-stopped");
    }

    private playSfx(key: string, volume: number = 0.5): void {
        if (this.cache?.audio?.exists?.(key)) {
            this.sound?.play(key, { volume });
        }
    }
}

