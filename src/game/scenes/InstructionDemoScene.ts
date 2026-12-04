import * as Phaser from 'phaser';
import { GameHUD } from '../GameHUD';
import { GlassPlatformManager } from '../GlassPlatformManager';
import { JumpPadManager } from '../JumpPadManager';
import { LevelLoader, LoadedLevel } from '../LevelLoader';
import { LevelDefinition, TiledMapJson } from '../Levels/levels';
import { ParallaxBackground } from '../ParallaxBackground';
import { Player } from '../Player';
import { DetectObjectTarget, pixelsToUnits, Raycaster } from '../Raycaster';
import { TilemapCollider } from '../TilemapCollider';

export const DEMO_COLS = 14;
export const DEMO_ROWS = 8;
export const DEMO_TILE_SIZE = 64;
export const DEMO_WIDTH = DEMO_COLS * DEMO_TILE_SIZE; // 896
export const DEMO_HEIGHT = DEMO_ROWS * DEMO_TILE_SIZE; // 512

export interface DemoHoverInfo {
    x: number;
    y: number;
    types: string[];
}

export interface InstructionDemoCallbacks {
    onHoverChange?: (hover: DemoHoverInfo | null) => void;
    onSignalKeyState?: (pressed: boolean) => void;
}

interface TeleportBeamBar {
    rect: Phaser.GameObjects.Rectangle;
    baseY: number;
    riseHeight: number;
    progress: number;
}

interface KeycardEntity {
    sprite: Phaser.GameObjects.Image;
    baseY: number;
    collected: boolean;
}

interface DoorEntity {
    sprite: Phaser.Physics.Arcade.Image;
    collider: Phaser.Physics.Arcade.Collider;
    isOpen: boolean;
}

// 1-based Tiled GIDs for TilesetV1 (gid = localIndex + 1)
const GID = {
    EMPTY: 0,
    FLOOR_L: 1,
    FLOOR_M: 2,
    FLOOR_R: 3,
    THIN_R: 5,
    WALL_L: 10,
    FILL: 11,
    WALL_R: 12,
    BLOCK_1X1: 13,
    THIN_M: 14,
    WALL_1x1: 24,
    TOP_1x1: 25,
    ONE_WAY_L: 38,
    ONE_WAY_R: 39,
    GLASS: 40,
    JUMP_PAD: 41,
    DANGER: 45,
} as const;

interface DemoObjectSpec {
    name: 'goal' | 'key' | 'door';
    x: number;
    y: number;
}

function createEmptyGrid(): number[][] {
    return Array.from({ length: DEMO_ROWS }, () =>
        Array<number>(DEMO_COLS).fill(GID.EMPTY)
    );
}

function fillStandardFloor(grid: number[][]): void {
    for (let c = 0; c < DEMO_COLS; c++) {
        grid[6][c] =
            c === 0 ? GID.FLOOR_L : c === DEMO_COLS - 1 ? GID.FLOOR_R : GID.FLOOR_M;
        grid[7][c] =
            c === 0 ? GID.WALL_L : c === DEMO_COLS - 1 ? GID.WALL_R : GID.FILL;
    }
}

function buildDemoDefinition(
    id: number,
    grid: number[][],
    spawn: { x: number; y: number },
    objects: DemoObjectSpec[]
): LevelDefinition {
    const flatData: number[] = [];
    for (let r = 0; r < DEMO_ROWS; r++) {
        for (let c = 0; c < DEMO_COLS; c++) {
            flatData.push(grid[r][c]);
        }
    }

    const mapData: TiledMapJson = {
        compressionlevel: -1,
        height: DEMO_ROWS,
        infinite: false,
        layers: [
            {
                data: flatData,
                height: DEMO_ROWS,
                id: 1,
                name: 'Ground',
                opacity: 1,
                type: 'tilelayer',
                visible: true,
                width: DEMO_COLS,
                x: 0,
                y: 0,
            } as unknown as TiledMapJson['layers'][number],
            {
                draworder: 'topdown',
                id: 2,
                name: 'Objects',
                objects: objects.map((obj, idx) => ({
                    height: 0,
                    id: idx + 1,
                    name: obj.name,
                    point: true,
                    rotation: 0,
                    type: obj.name,
                    visible: true,
                    width: 0,
                    x: obj.x,
                    y: obj.y,
                })),
                opacity: 1,
                type: 'objectgroup',
                visible: true,
                x: 0,
                y: 0,
            } as unknown as TiledMapJson['layers'][number],
        ],
        nextlayerid: 3,
        nextobjectid: objects.length + 1,
        orientation: 'orthogonal',
        renderorder: 'right-down',
        tiledversion: '1.12.2',
        tileheight: DEMO_TILE_SIZE,
        tilesets: [
            {
                columns: 9,
                firstgid: 1,
                image: 'tiles/TilesetV1.png',
                imageheight: 320,
                imagewidth: 576,
                margin: 0,
                name: 'TilesetV1',
                spacing: 0,
                tilecount: 45,
                tileheight: DEMO_TILE_SIZE,
                tilewidth: DEMO_TILE_SIZE,
            },
        ],
        tilewidth: DEMO_TILE_SIZE,
        type: 'map',
        version: '1.10',
        width: DEMO_COLS,
    };

    return {
        id,
        name: `Demo ${id}`,
        mapData,
        spawn,
        starterCode: '',
    };
}

/**
 * Builds the 5 miniature levels used on the Instructions page slides:
 * 0: start() + sleep() + jump() over a block to the teleporter
 * 1: update() + detect() raycast jumping over green hazard tiles
 * 2: keycard pickup + Spacebar signal() stun override + locked door
 * 3: getPosition() + track(y) live HUD readout with a jump-pad launch onto an upper ledge
 * 4: glass platforms shattering on jump + live hover coordinate readout
 */
function getSlideDefinition(slideIndex: number): LevelDefinition {
    const grid = createEmptyGrid();

    if (slideIndex === 0) {
        fillStandardFloor(grid);
        grid[5][7] = GID.BLOCK_1X1;
        return buildDemoDefinition(100, grid, { x: 128, y: 324 }, [
            { name: 'goal', x: 768, y: 352 },
        ]);
    }

    if (slideIndex === 1) {
        fillStandardFloor(grid);
        grid[6][6] = GID.DANGER;
        grid[6][7] = GID.DANGER;
        return buildDemoDefinition(101, grid, { x: 112, y: 324 }, [
            { name: 'goal', x: 800, y: 352 },
        ]);
    }

    if (slideIndex === 2) {
        fillStandardFloor(grid);
        grid[3][0] = GID.TOP_1x1;
        grid[4][0] = GID.WALL_1x1;
        grid[5][0] = GID.WALL_1x1;
        return buildDemoDefinition(
            102,
            grid,
            { x: 368, y: 324 },
            [
                { name: 'key', x: 192, y: 344 },
                { name: 'door', x: 640, y: 352 },
                { name: 'goal', x: 792, y: 352 },
            ]
        );
    }

    if (slideIndex === 3) {
        // Lower floor + jump pad at col 8, row 5; upper solid ledge cols 1..4 + one-way cols 5..10 on row 3
        fillStandardFloor(grid);
        grid[5][8] = GID.JUMP_PAD;
        grid[3][0] = GID.THIN_M;
        grid[3][1] = GID.THIN_M;
        grid[3][2] = GID.THIN_M;
        grid[3][3] = GID.THIN_M;
        grid[3][4] = GID.THIN_R;
        grid[3][11] = GID.ONE_WAY_R;
        for (let c = 5; c <= 10; c++) {
            grid[3][c] = GID.ONE_WAY_L;
        }
        return buildDemoDefinition(103, grid, { x: 144, y: 324 }, [
            { name: 'goal', x: 144, y: 160 },
        ]);
    }

    // Slide 4: solid start ledge (cols 0..2), glass bridge (cols 3..4), narrow hazard pit (cols 3..6)
    // with solid backing underneath, and solid goal ledge (cols 7..13) well within jump range
    for (let c = 0; c <= 2; c++) {
        grid[5][c] = c === 0 ? GID.FLOOR_L : c === 2 ? GID.FLOOR_R : GID.FLOOR_M;
        grid[6][c] = c === 0 ? GID.WALL_L : c === 2 ? GID.WALL_R : GID.FILL;
        grid[7][c] = c === 0 ? GID.WALL_L : c === 2 ? GID.WALL_R : GID.FILL;
    }
    grid[5][3] = GID.GLASS;
    grid[5][4] = GID.GLASS;
    for (let c = 3; c <= 6; c++) {
        grid[6][c] = GID.DANGER;
        grid[7][c] = GID.FILL;
    }
    for (let c = 7; c < DEMO_COLS; c++) {
        grid[5][c] =
            c === 7 ? GID.FLOOR_L : c === DEMO_COLS - 1 ? GID.FLOOR_R : GID.FLOOR_M;
        grid[6][c] =
            c === 7 ? GID.WALL_L : c === DEMO_COLS - 1 ? GID.WALL_R : GID.FILL;
        grid[7][c] =
            c === 7 ? GID.WALL_L : c === DEMO_COLS - 1 ? GID.WALL_R : GID.FILL;
    }

    return buildDemoDefinition(104, grid, { x: 88, y: 260 }, [
        { name: 'goal', x: 736, y: 288 },
    ]);
}

/**
 * Self-contained Phaser scene driving the live, looping gameplay previews
 * on the Instructions page without emitting any global EventBus events.
 */
export class InstructionDemoScene extends Phaser.Scene {
    private slideIndex: number = 0;
    private callbacks: InstructionDemoCallbacks;

    private parallaxBg: ParallaxBackground | null = null;
    private hud: GameHUD | null = null;
    private currentLevel: LoadedLevel | null = null;
    private player: Player | null = null;
    private tilemapCollider: TilemapCollider | null = null;
    private glassPlatforms: GlassPlatformManager | null = null;
    private jumpPads: JumpPadManager | null = null;
    private raycaster: Raycaster | null = null;

    private goalMarker: Phaser.GameObjects.Image | null = null;
    private goalTeleportBars: TeleportBeamBar[] = [];
    private keycardEntities: KeycardEntity[] = [];
    private doorEntities: DoorEntity[] = [];

    private fadeOverlay: Phaser.GameObjects.Rectangle | null = null;
    private fadeTween: Phaser.Tweens.Tween | null = null;
    private activeTimers: Phaser.Time.TimerEvent[] = [];
    private loopToken: number = 0;
    private isRunningAction: boolean = false;
    private isReady: boolean = false;
    private trackedY: number = 0;

    constructor(initialSlide: number = 0, callbacks: InstructionDemoCallbacks = {}) {
        super('InstructionDemoScene');
        this.slideIndex = initialSlide;
        this.callbacks = callbacks;
    }

    public setCallbacks(callbacks: InstructionDemoCallbacks): void {
        this.callbacks = callbacks;
    }

    public setSlideIndex(index: number): void {
        if (this.slideIndex === index && this.isReady) return;
        this.slideIndex = index;
        if (this.isReady) {
            this.loadSlide(index);
        }
    }

    preload(): void {
        this.load.setPath('assets');
        this.load.image('bg-sky', 'bg_neon_SKY.png');
        this.load.image('bg-city', 'bg_blue_CITY.png');
        this.load.image('keycard', 'keycard1.png');
        this.load.image('door-closed', 'Locked-door-1.png');
        this.load.image('door-open', 'Locked-door-2.png');
        this.load.image('goal-teleport', 'teleport1.png');
        Player.preload(this);
        LevelLoader.preload(this);
        JumpPadManager.preload(this);
    }

    create(): void {
        this.cameras.main.setZoom(1);
        this.parallaxBg = new ParallaxBackground(this);
        this.hud = new GameHUD(this);
        this.raycaster = new Raycaster(this);

        this.fadeOverlay = this.add
            .rectangle(0, 0, DEMO_WIDTH, DEMO_HEIGHT, 0x120c24, 1)
            .setOrigin(0, 0)
            .setScrollFactor(0)
            .setDepth(500)
            .setAlpha(0);

        this.setupHoverTracking();

        this.events.on(Phaser.Scenes.Events.SHUTDOWN, () => {
            this.clearScenarioTimers();
            this.fadeTween?.stop();
            this.parallaxBg?.destroy();
            this.hud?.destroy();
            this.raycaster?.destroy();
            this.teardownLevel();
        });

        this.isReady = true;
        this.loadSlide(this.slideIndex);
    }

    private setupHoverTracking(): void {
        this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
            if (!this.currentLevel) return;
            const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
            const tileW = this.currentLevel.map.tileWidth || 64;
            const tileH = this.currentLevel.map.tileHeight || 64;
            const mapH = this.currentLevel.map.heightInPixels || DEMO_HEIGHT;
            const x = Math.max(0, Math.round(pixelsToUnits(worldPoint.x, tileW)));
            const y = Math.max(0, Math.round(pixelsToUnits(mapH - worldPoint.y, tileH)));
            const types = this.getHoverTypesAt(worldPoint.x, worldPoint.y);
            this.callbacks.onHoverChange?.({ x, y, types });
        });

        this.input.on('pointerout', () => {
            this.callbacks.onHoverChange?.(null);
        });
    }

    private getHoverTypesAt(worldX: number, worldY: number): string[] {
        const types: string[] = [];
        const addType = (t: string) => {
            if (!types.includes(t)) types.push(t);
        };

        if (this.goalMarker?.getBounds().contains(worldX, worldY)) {
            addType('goal');
        }
        for (const kc of this.keycardEntities) {
            if (!kc.collected && kc.sprite.getBounds().contains(worldX, worldY)) {
                addType('key');
            }
        }
        for (const door of this.doorEntities) {
            if (!door.isOpen && door.sprite.getBounds().contains(worldX, worldY)) {
                addType('door');
            }
        }

        if (this.currentLevel) {
            const col = Math.floor(worldX / DEMO_TILE_SIZE);
            const row = Math.floor(worldY / DEMO_TILE_SIZE);
            const solidSet = new Set(this.currentLevel.solidGids);
            for (const layer of this.currentLevel.collidingLayers) {
                const tile = layer.getTileAt(col, row);
                if (!tile || tile.index < 0) continue;
                if (solidSet.has(tile.index)) {
                    addType('ground');
                } else if (this.currentLevel.oneWayGids.has(tile.index)) {
                    addType('platform');
                    addType('ground');
                } else if (
                    this.currentLevel.glassGids.has(tile.index) &&
                    tile.visible !== false
                ) {
                    addType('glass');
                    addType('platform');
                    addType('ground');
                } else if (this.currentLevel.jumpPadGids.has(tile.index)) {
                    addType('jump-pad');
                } else if (this.currentLevel.dangerGids.has(tile.index)) {
                    addType('danger');
                }
            }
        }
        return types;
    }

    private getPlayerUnitsPosition(): { x: number; y: number } {
        if (!this.player) return { x: 0, y: 0 };
        const mapH = this.currentLevel?.map.heightInPixels || DEMO_HEIGHT;
        return {
            x: Math.round(pixelsToUnits(this.player.x, DEMO_TILE_SIZE)),
            y: Math.round(pixelsToUnits(mapH - this.player.y, DEMO_TILE_SIZE)),
        };
    }

    private teardownLevel(): void {
        this.raycaster?.clearVisuals();
        this.hud?.reset();
        this.tilemapCollider?.destroy();
        this.tilemapCollider = null;
        this.glassPlatforms?.destroy();
        this.glassPlatforms = null;
        this.jumpPads?.destroy();
        this.jumpPads = null;

        for (const kc of this.keycardEntities) kc.sprite.destroy();
        this.keycardEntities = [];
        for (const door of this.doorEntities) {
            door.collider.destroy();
            door.sprite.destroy();
        }
        this.doorEntities = [];
        for (const bar of this.goalTeleportBars) bar.rect.destroy();
        this.goalTeleportBars = [];
        this.goalMarker?.destroy();
        this.goalMarker = null;

        this.currentLevel?.destroy();
        this.currentLevel = null;
    }

    private loadSlide(index: number): void {
        this.loopToken++;
        this.clearScenarioTimers();
        this.fadeTween?.stop();
        this.fadeOverlay?.setAlpha(0);
        this.callbacks.onSignalKeyState?.(false);
        this.callbacks.onHoverChange?.(null);

        this.teardownLevel();

        const def = getSlideDefinition(index);
        const loaded = LevelLoader.loadDefinition(this, def, `demo-slide-${index}`);
        // Allow smooth high arcs above y = 0 (e.g. jump pad launch) without hitting an invisible ceiling
        this.physics.world.setBoundsCollision(true, true, false, false);
        this.currentLevel = loaded;

        if (loaded.goal) {
            this.goalMarker = this.add
                .image(loaded.goal.x, loaded.goal.y, 'goal-teleport')
                .setOrigin(0.5, 0.5)
                .setScale(2)
                .setDepth(5);
            this.spawnGoalTeleportBars(loaded.goal.x, loaded.goal.y);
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
                this.doorEntities
                    .filter((d) => !d.isOpen)
                    .map((d) => d.sprite),
            {
                onGlassContact: (tiles, centerX) =>
                    this.glassPlatforms?.notifySteppedOn(tiles, centerX),
                onJumpOff: () => this.glassPlatforms?.notifyJumpOff(),
            }
        );

        this.spawnInteractables(loaded);
        this.cameras.main.centerOn(DEMO_WIDTH / 2, DEMO_HEIGHT / 2);
        this.parallaxBg?.configureForCamera();

        this.startLoopCycle();
    }

    private spawnGoalTeleportBars(goalX: number, goalY: number): void {
        const barCount = 4;
        const baseY = goalY + 22;
        const riseHeight = 72;
        for (let i = 0; i < barCount; i++) {
            const progress = i / barCount;
            const rect = this.add
                .rectangle(
                    Math.round(goalX),
                    Math.round(baseY - progress * riseHeight),
                    48,
                    6,
                    0x38bdf8,
                    1
                )
                .setStrokeStyle(2, 0xffffff, 1)
                .setOrigin(0.5, 0.5)
                .setDepth(6);
            this.goalTeleportBars.push({ rect, baseY, riseHeight, progress });
        }
    }

    private spawnInteractables(loaded: LoadedLevel): void {
        if (!this.player) return;
        for (const kc of loaded.keycards) {
            const sprite = this.add
                .image(kc.x, kc.y, 'keycard')
                .setOrigin(0.5, 0.5)
                .setDepth(6);
            this.keycardEntities.push({ sprite, baseY: kc.y, collected: false });
        }
        for (const door of loaded.doors) {
            const sprite = this.physics.add
                .staticImage(door.x, door.y, 'door-closed')
                .setOrigin(0.5, 0.5)
                .setDepth(4);
            sprite.refreshBody();
            const entity: DoorEntity = {
                sprite,
                collider: null as unknown as Phaser.Physics.Arcade.Collider,
                isOpen: false,
            };
            entity.collider = this.physics.add.collider(
                this.player,
                sprite,
                undefined,
                () => !entity.isOpen,
                this
            );
            this.doorEntities.push(entity);
        }
    }

    private resetInteractables(): void {
        for (const kc of this.keycardEntities) {
            kc.collected = false;
            kc.sprite.setVisible(true);
            kc.sprite.setY(kc.baseY);
        }
        for (const door of this.doorEntities) {
            door.isOpen = false;
            door.sprite.setTexture('door-closed');
            const body = door.sprite.body as Phaser.Physics.Arcade.StaticBody | null;
            if (body) body.enable = true;
        }
    }

    private clearScenarioTimers(): void {
        for (const t of this.activeTimers) {
            t.remove(false);
        }
        this.activeTimers = [];
    }

    private schedule(delayMs: number, fn: () => void): void {
        const token = this.loopToken;
        const timer = this.time.delayedCall(delayMs, () => {
            if (this.loopToken !== token) return;
            fn();
        });
        this.activeTimers.push(timer);
    }

    private scheduleLoop(intervalMs: number, fn: () => void): void {
        const token = this.loopToken;
        const timer = this.time.addEvent({
            delay: intervalMs,
            loop: true,
            callback: () => {
                if (this.loopToken !== token) return;
                fn();
            },
        });
        this.activeTimers.push(timer);
    }

    private startLoopCycle(): void {
        if (!this.player) return;
        this.clearScenarioTimers();
        this.callbacks.onSignalKeyState?.(false);

        this.raycaster?.clearVisuals();
        this.tilemapCollider?.reset();
        this.glassPlatforms?.reset();
        this.jumpPads?.reset();
        this.resetInteractables();
        this.player.reset();
        this.hud?.reset();
        this.physics.resume();
        this.isRunningAction = false;

        if (this.slideIndex === 3) {
            this.trackedY = this.getPlayerUnitsPosition().y;
            this.hud?.registerTrack('y', () => this.trackedY);
        }

        // Short pause at spawn before code starts running so the loop feels calm and readable
        this.schedule(450, () => {
            if (!this.player) return;
            this.isRunningAction = true;
            this.runSlideScenario(this.slideIndex);
        });

        // Safety fallback so a backgrounded browser tab can never stall a loop permanently
        this.schedule(7500, () => {
            this.finishAndRestartLoop();
        });
    }

    private runSlideScenario(index: number): void {
        const player = this.player;
        if (!player) return;

        if (index === 0) {
            // function start() { moveRight(); sleep(700); jump(); }
            player.moveRight();
            player.setSleeping(true);
            this.schedule(700, () => {
                player.setSleeping(false);
                player.jump();
            });
            return;
        }

        if (index === 1) {
            // function update() { moveRight(); if (detect(-28, 'danger', 22)) jump(); }
            this.scheduleLoop(100, () => {
                if (!this.isRunningAction || !this.player || !this.currentLevel) return;
                this.player.moveRight();
                const hit = this.raycaster?.detect(
                    this.player.x,
                    this.player.y,
                    this.currentLevel,
                    this.getDetectObjects(),
                    -28,
                    'danger',
                    22
                );
                if (hit === true) {
                    this.player.jump();
                }
            });
            return;
        }

        if (index === 2) {
            // Walk left to grab keycard, then Spacebar triggers signal() (0.5s stun + flip right)
            let goingRight = false;
            let signalFired = false;
            let inStun = false;

            this.scheduleLoop(100, () => {
                if (!this.isRunningAction || !this.player || inStun) return;
                if (goingRight) {
                    this.player.moveRight();
                } else {
                    this.player.moveLeft();
                }

                if (!signalFired && this.player.hasKeycard) {
                    signalFired = true;
                    this.schedule(180, () => {
                        if (!this.player) return;
                        inStun = true;
                        this.callbacks.onSignalKeyState?.(true);
                        this.player.stopMoving();
                        this.player.setVelocity(0, 0);
                        this.player.setStunned(true);

                        this.schedule(500, () => {
                            if (!this.player) return;
                            this.player.setStunned(false);
                            this.callbacks.onSignalKeyState?.(false);
                            goingRight = true;
                            inStun = false;
                            this.player.moveRight();
                        });
                    });
                }
            });
            return;
        }

        if (index === 3) {
            // getPosition() + track(y): walk onto jump pad, steer left once y >= 50
            this.scheduleLoop(100, () => {
                if (!this.isRunningAction || !this.player) return;
                this.trackedY = this.getPlayerUnitsPosition().y;
                this.hud?.evaluateTrackedVariables();
                if (this.trackedY < 50) {
                    this.player.moveRight();
                } else {
                    this.player.moveLeft();
                }
            });
            return;
        }

        // index === 4: Glass bridge + hover readout
        // Wait until the robot's center has stepped onto the glass bridge (x >= 208) so it
        // visibly cracks/shatters the glass and clears the pit with plenty of room to spare.
        this.scheduleLoop(80, () => {
            if (!this.isRunningAction || !this.player) return;
            this.player.moveRight();
            if (this.player.x >= 208 && this.isTouchingGlass()) {
                this.player.jump();
            }
        });
    }

    private isTouchingGlass(): boolean {
        const body = this.player?.body as Phaser.Physics.Arcade.Body | null;
        if (!body || !this.currentLevel) return false;
        if (!(body.blocked.down || body.touching.down)) return false;

        for (const layer of this.currentLevel.collidingLayers) {
            const tiles = layer.getTilesWithinWorldXY(
                body.position.x + 2,
                body.bottom - 2,
                Math.max(1, body.width - 4),
                6,
                { isNotEmpty: true }
            );
            for (const tile of tiles) {
                if (Math.abs(body.bottom - tile.getTop()) > 4) continue;
                if (
                    this.currentLevel.glassGids.has(tile.index) &&
                    tile.visible !== false
                ) {
                    return true;
                }
            }
        }
        return false;
    }

    private isTouchingDangerTile(): boolean {
        const body = this.player?.body as Phaser.Physics.Arcade.Body | null;
        if (!body || !this.currentLevel || this.currentLevel.dangerGids.size === 0) {
            return false;
        }

        const left = body.position.x;
        const top = body.position.y;
        const right = left + body.width;
        const bottom = top + body.height;
        const topExtend = 2;
        const sideInset = 6;
        const bottomInset = 6;

        for (const layer of this.currentLevel.collidingLayers) {
            const tiles = layer.getTilesWithinWorldXY(
                left,
                top,
                body.width,
                body.height + topExtend,
                { isNotEmpty: true }
            );
            for (const tile of tiles) {
                if (!this.currentLevel.dangerGids.has(tile.index)) continue;
                if (
                    right > tile.getLeft() + sideInset &&
                    left < tile.getRight() - sideInset &&
                    bottom > tile.getTop() - topExtend &&
                    top < tile.getBottom() - bottomInset
                ) {
                    return true;
                }
            }
        }
        return false;
    }

    private getDetectObjects(): DetectObjectTarget[] {
        const objects: DetectObjectTarget[] = [];
        if (this.goalMarker) {
            const b = this.goalMarker.getBounds();
            objects.push({ type: 'goal', x: b.x, y: b.y, width: b.width, height: b.height });
        }
        return objects;
    }

    private finishAndRestartLoop(holdMs: number = 800): void {
        if (!this.player) return;
        this.loopToken++;
        this.clearScenarioTimers();
        this.isRunningAction = false;
        this.callbacks.onSignalKeyState?.(false);
        this.player.setSleeping(false);
        this.player.setStunned(false);
        this.player.stopMoving();
        this.player.setVelocity(0, 0);

        if (this.slideIndex === 3) {
            this.trackedY = this.getPlayerUnitsPosition().y;
            this.hud?.evaluateTrackedVariables();
        }

        // Hold briefly so the outcome reads clearly, then smoothly fade-reset
        this.schedule(holdMs, () => {
            if (!this.fadeOverlay) {
                this.startLoopCycle();
                return;
            }
            const token = this.loopToken;
            this.fadeTween?.stop();
            this.fadeTween = this.tweens.add({
                targets: this.fadeOverlay,
                alpha: 1,
                duration: 180,
                ease: 'Quad.easeIn',
                onComplete: () => {
                    if (this.loopToken !== token) return;
                    this.startLoopCycle();
                    this.fadeTween = this.tweens.add({
                        targets: this.fadeOverlay,
                        alpha: 0,
                        duration: 180,
                        ease: 'Quad.easeOut',
                    });
                },
            });
        });
    }

    update(time: number, delta: number): void {
        this.parallaxBg?.update();

        for (const kc of this.keycardEntities) {
            if (!kc.collected) {
                kc.sprite.setY(kc.baseY + Math.sin(time / 350) * 6);
            }
        }

        const cycleMs = 1400;
        const step = delta / cycleMs;
        for (const bar of this.goalTeleportBars) {
            bar.progress = (bar.progress + step) % 1;
            bar.rect.setY(Math.round(bar.baseY - bar.progress * bar.riseHeight));
            bar.rect.setAlpha(bar.progress > 0.8 ? (1 - bar.progress) / 0.2 : 1);
        }

        this.glassPlatforms?.update(delta, true, false);
        this.jumpPads?.update(delta, false);

        if (!this.player) return;
        this.player.update(delta);

        if (!this.isRunningAction) return;

        this.jumpPads?.checkPlayerLaunch(this.player);

        // Keycard pickup
        const playerBounds = this.player.getBounds();
        for (const kc of this.keycardEntities) {
            if (kc.collected) continue;
            if (
                Phaser.Geom.Intersects.RectangleToRectangle(
                    playerBounds,
                    kc.sprite.getBounds()
                )
            ) {
                kc.collected = true;
                kc.sprite.setVisible(false);
                this.player.setHasKeycard(true);
            }
        }

        // Door auto-unlock
        if (this.player.hasKeycard) {
            for (const door of this.doorEntities) {
                if (door.isOpen) continue;
                const dx = Math.abs(this.player.x - door.sprite.x);
                const dy = Math.abs(this.player.y - door.sprite.y);
                if (dx <= 160 && dy <= 128) {
                    door.isOpen = true;
                    door.sprite.setTexture('door-open');
                    const body = door.sprite.body as Phaser.Physics.Arcade.StaticBody | null;
                    if (body) body.enable = false;
                    this.player.setHasKeycard(false);
                }
            }
        }

        // Danger tile check (never allow passing through hazard tiles)
        if (this.isTouchingDangerTile()) {
            this.finishAndRestartLoop(300);
            return;
        }

        // Goal check
        if (
            this.goalMarker &&
            Phaser.Geom.Intersects.RectangleToRectangle(
                playerBounds,
                this.goalMarker.getBounds()
            )
        ) {
            this.finishAndRestartLoop();
            return;
        }

        // Fall off map safety reset
        if (this.player.y > DEMO_HEIGHT + 120) {
            this.finishAndRestartLoop(250);
        }
    }
}
