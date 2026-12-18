import * as Phaser from "phaser";
import { LoadedLevel } from "./LevelLoader";

export type GlassPlatformStatus = "intact" | "cracking" | "broken";

interface GlassPlatformEntry {
    tile: Phaser.Tilemaps.Tile;
    left: number;
    top: number;
    width: number;
    height: number;
    status: GlassPlatformStatus;
    elapsedMs: number;
    impactRatioX: number;
    wasPlayerStanding: boolean;
    fleckTimerMs: number;
    sheenOffsetMs: number;
}

interface GlassShard {
    x: number;
    y: number;
    vx: number;
    vy: number;
    angle: number;
    angularVel: number;
    /** Local polygon vertices relative to (0, 0). */
    points: Array<{ x: number; y: number }>;
    fillColor: number;
    strokeColor: number;
    ageMs: number;
    lifeMs: number;
}

const CRACK_DURATION_MS = 500;
const SHARD_GRAVITY = 950;
const SHARD_LIFE_MS = 480;
const FLECK_LIFE_MS = 320;
const SHEEN_CYCLE_MS = 8000;
const SHEEN_SWEEP_MS = 520;
const GLASS_SLAB_TOP_OFFSET = 3;
const GLASS_SLAB_HEIGHT = 18;
const GLASS_PLATFORM_BREAK_SFX = {
    key: "glass-platform-break-sfx",
    path: "sound/Platform_break.wav",
};

/**
 * Manages breakable jump-through glass platform tiles (TilesetV1 local index 39):
 * - Idle: subtle staggered diagonal light sheen so players can recognize fragile glass.
 * - Cracking: impact flash, procedural jagged crack lines radiating from the landing spot,
 *   intensifying micro-shudder, and falling glass flecks.
 * - Shatter: hides the tile (disabling collision and raycast detection) after 500ms
 *   OR immediately when the player jumps off it, bursting into tumbling glass shards.
 * - Reset: restores all glass tiles intact on Stop, Run, or Death/Reset.
 */
export class GlassPlatformManager {
    public static preload(scene: Phaser.Scene): void {
        if (
            scene?.load?.audio &&
            !scene.cache?.audio?.exists?.(GLASS_PLATFORM_BREAK_SFX.key)
        ) {
            scene.load.audio(
                GLASS_PLATFORM_BREAK_SFX.key,
                GLASS_PLATFORM_BREAK_SFX.path,
            );
        }
    }
    private platformsByTile = new Map<
        Phaser.Tilemaps.Tile,
        GlassPlatformEntry
    >();
    private platforms: GlassPlatformEntry[] = [];
    private shards: GlassShard[] = [];
    private fxGraphics: Phaser.GameObjects.Graphics | null = null;
    private sheenTimeMs: number = 0;
    private readonly crackDurationMs: number;

    private readonly scene: Phaser.Scene;

    constructor(
        scene: Phaser.Scene,
        level: LoadedLevel,
        crackDurationMs: number = CRACK_DURATION_MS,
    ) {
        this.crackDurationMs = crackDurationMs;
        this.scene = scene;
        const glassGids = level.glassGids;
        if (glassGids && glassGids.size > 0) {
            for (const layer of level.collidingLayers) {
                if (typeof layer.forEachTile !== "function") continue;
                layer.forEachTile((tile) => {
                    if (!tile || !glassGids.has(tile.index)) return;
                    const left = tile.getLeft();
                    const top = tile.getTop();
                    const width = tile.getRight() - left;
                    const height = tile.getBottom() - top;
                    const entry: GlassPlatformEntry = {
                        tile,
                        left,
                        top,
                        width: width > 0 ? width : 64,
                        height: height > 0 ? height : 64,
                        status: "intact",
                        elapsedMs: 0,
                        impactRatioX: 0.5,
                        wasPlayerStanding: false,
                        fleckTimerMs: 0,
                        sheenOffsetMs:
                            (tile.x * 230 + tile.y * 170) % SHEEN_CYCLE_MS,
                    };
                    this.platforms.push(entry);
                    this.platformsByTile.set(tile, entry);
                });
            }
        }

        if (this.platforms.length > 0 && scene.add?.graphics) {
            this.fxGraphics = scene.add.graphics();
            this.fxGraphics.setDepth(9);
        }
    }

    /**
     * Called on each physics step with the glass tiles the player is currently standing on.
     * Starts the cracking sequence on newly stepped-on intact glass tiles.
     */
    public notifySteppedOn(
        contactedTiles: Phaser.Tilemaps.Tile[],
        playerCenterX: number,
    ): void {
        const contactedSet = new Set(contactedTiles);

        for (const entry of this.platforms) {
            const isStandingNow = contactedSet.has(entry.tile);
            entry.wasPlayerStanding = isStandingNow;

            if (isStandingNow && entry.status === "intact") {
                entry.status = "cracking";
                entry.elapsedMs = 0;
                entry.fleckTimerMs = 0;
                const ratio = (playerCenterX - entry.left) / entry.width;
                entry.impactRatioX = Math.max(0.15, Math.min(0.85, ratio));
                this.spawnCrackFlecks(entry, 2);
            }
        }
    }

    /**
     * Called when the player jumps upward (velocity.y < 0).
     * Immediately shatters any cracking glass platform the player was standing on.
     */
    public notifyJumpOff(): void {
        for (const entry of this.platforms) {
            if (entry.status === "cracking" && entry.wasPlayerStanding) {
                this.shatter(entry);
            }
            entry.wasPlayerStanding = false;
        }
    }

    /**
     * Advances crack timers, shard physics, and redraws all glass visual effects.
     */
    public update(
        delta: number,
        isSimulating: boolean,
        isPaused: boolean = false,
    ): void {
        if (
            isPaused ||
            (this.platforms.length === 0 && this.shards.length === 0)
        ) {
            return;
        }

        this.sheenTimeMs += delta;

        if (isSimulating) {
            for (const entry of this.platforms) {
                if (entry.status !== "cracking") continue;

                entry.elapsedMs += delta;
                entry.fleckTimerMs += delta;

                if (entry.fleckTimerMs >= 110) {
                    entry.fleckTimerMs = 0;
                    this.spawnCrackFlecks(entry, 1);
                }

                if (entry.elapsedMs >= this.crackDurationMs) {
                    this.shatter(entry);
                }
            }
        }

        // Advance falling glass shards and dust flecks
        const dt = delta / 1000;
        for (let i = this.shards.length - 1; i >= 0; i--) {
            const shard = this.shards[i];
            shard.ageMs += delta;
            if (shard.ageMs >= shard.lifeMs) {
                this.shards.splice(i, 1);
                continue;
            }
            shard.vy += SHARD_GRAVITY * dt;
            shard.x += shard.vx * dt;
            shard.y += shard.vy * dt;
            shard.angle += shard.angularVel * dt;
        }

        this.redrawEffects();
    }

    /**
     * Restores all glass platforms to intact and clears active shards.
     */
    public reset(): void {
        for (const entry of this.platforms) {
            entry.status = "intact";
            entry.elapsedMs = 0;
            entry.fleckTimerMs = 0;
            entry.wasPlayerStanding = false;
            entry.tile.visible = true;
        }
        this.shards = [];
        this.fxGraphics?.clear();
    }

    /**
     * Returns the current status of a tracked glass tile (primarily for unit tests).
     */
    public getStatus(
        tile: Phaser.Tilemaps.Tile,
    ): GlassPlatformStatus | undefined {
        return this.platformsByTile.get(tile)?.status;
    }

    public destroy(): void {
        this.reset();
        this.fxGraphics?.destroy();
        this.fxGraphics = null;
        this.platforms = [];
        this.platformsByTile.clear();
    }

    private shatter(entry: GlassPlatformEntry): void {
        if (entry.status === "broken") return;
        entry.status = "broken";
        entry.wasPlayerStanding = false;
        entry.tile.visible = false;
        this.spawnShatterShards(entry);

        if (this.scene.cache?.audio?.exists?.(GLASS_PLATFORM_BREAK_SFX.key)) {
            this.scene.sound?.play(GLASS_PLATFORM_BREAK_SFX.key, {
                volume: 0.5,
                rate: 2.0,
                seek: 0.8,
                detune: Phaser.Math.Between(-150, 150),
            });
        }
    }

    private spawnCrackFlecks(entry: GlassPlatformEntry, count: number): void {
        const slabBottom =
            entry.top + GLASS_SLAB_TOP_OFFSET + GLASS_SLAB_HEIGHT;
        for (let i = 0; i < count; i++) {
            const t = 0.15 + Math.random() * 0.7;
            const size = 2.5 + Math.random() * 2;
            this.shards.push({
                x: entry.left + entry.width * t,
                y: slabBottom,
                vx: (Math.random() - 0.5) * 40,
                vy: 20 + Math.random() * 40,
                angle: Math.random() * Math.PI * 2,
                angularVel: (Math.random() - 0.5) * 8,
                points: [
                    { x: -size, y: -size * 0.6 },
                    { x: size, y: -size * 0.2 },
                    { x: 0, y: size },
                ],
                fillColor: 0xe0faff,
                strokeColor: 0x0e7490,
                ageMs: 0,
                lifeMs: FLECK_LIFE_MS,
            });
        }
    }

    private spawnShatterShards(entry: GlassPlatformEntry): void {
        const shardCount = 10;
        const colors = [0xcffafe, 0x67e8f9, 0xe0faff, 0xffffff];
        const slabTop = entry.top + GLASS_SLAB_TOP_OFFSET;

        for (let i = 0; i < shardCount; i++) {
            const frac = (i + 0.5) / shardCount;
            const x =
                entry.left + frac * entry.width + (Math.random() - 0.5) * 6;
            const y = slabTop + Math.random() * GLASS_SLAB_HEIGHT;
            const spread = (frac - 0.5) * 150 + (Math.random() - 0.5) * 60;
            const w = 5 + Math.random() * 6;
            const h = 4 + Math.random() * 5;

            // Irregular triangle or 4-sided glass splinter
            const points =
                i % 2 === 0
                    ? [
                          { x: -w * 0.6, y: -h * 0.5 },
                          { x: w * 0.7, y: -h * 0.2 },
                          { x: 0, y: h * 0.7 },
                      ]
                    : [
                          { x: -w * 0.5, y: -h * 0.4 },
                          { x: w * 0.5, y: -h * 0.6 },
                          { x: w * 0.6, y: h * 0.4 },
                          { x: -w * 0.3, y: h * 0.5 },
                      ];

            this.shards.push({
                x,
                y,
                vx: spread,
                vy: -90 + Math.random() * 110,
                angle: Math.random() * Math.PI * 2,
                angularVel: (Math.random() - 0.5) * 14,
                points,
                fillColor: colors[i % colors.length],
                strokeColor: 0x0e7490,
                ageMs: 0,
                lifeMs: SHARD_LIFE_MS + Math.random() * 120,
            });
        }
    }

    private redrawEffects(): void {
        const gfx = this.fxGraphics;
        if (!gfx) return;

        gfx.clear();

        for (const entry of this.platforms) {
            if (entry.status === "intact") {
                this.drawIdleSheen(gfx, entry);
            } else if (entry.status === "cracking") {
                this.drawCrackingOverlay(gfx, entry);
            }
        }

        for (const shard of this.shards) {
            const alpha = Math.max(0, 1 - shard.ageMs / shard.lifeMs);
            const cos = Math.cos(shard.angle);
            const sin = Math.sin(shard.angle);
            const worldPts = shard.points.map((pt) => ({
                x: shard.x + pt.x * cos - pt.y * sin,
                y: shard.y + pt.x * sin + pt.y * cos,
            }));

            gfx.fillStyle(shard.fillColor, alpha * 0.88);
            gfx.lineStyle(1.5, shard.strokeColor, alpha * 0.75);
            gfx.beginPath();
            gfx.moveTo(worldPts[0].x, worldPts[0].y);
            for (let i = 1; i < worldPts.length; i++) {
                gfx.lineTo(worldPts[i].x, worldPts[i].y);
            }
            gfx.closePath();
            gfx.fillPath();
            gfx.strokePath();
        }
    }

    private drawIdleSheen(
        gfx: Phaser.GameObjects.Graphics,
        entry: GlassPlatformEntry,
    ): void {
        const cyclePos =
            (this.sheenTimeMs + entry.sheenOffsetMs) % SHEEN_CYCLE_MS;
        if (cyclePos > SHEEN_SWEEP_MS) return;

        const progress = cyclePos / SHEEN_SWEEP_MS;
        const slabTop = entry.top + GLASS_SLAB_TOP_OFFSET + 1;
        const slabBottom = slabTop + GLASS_SLAB_HEIGHT - 2;
        const slant = 10;
        const barWidth = 10;
        const sweepX =
            entry.left - barWidth + progress * (entry.width + barWidth + slant);

        const clampX = (x: number) =>
            Math.max(entry.left + 2, Math.min(entry.left + entry.width - 2, x));
        const x1 = clampX(sweepX);
        const x2 = clampX(sweepX + barWidth);
        const x3 = clampX(sweepX + barWidth - slant);
        const x4 = clampX(sweepX - slant);

        if (x2 <= x1 && x3 <= x4) return;

        const alpha = Math.sin(progress * Math.PI) * 0.42;
        gfx.fillStyle(0xffffff, alpha);
        gfx.beginPath();
        gfx.moveTo(x1, slabTop);
        gfx.lineTo(x2, slabTop);
        gfx.lineTo(x3, slabBottom);
        gfx.lineTo(x4, slabBottom);
        gfx.closePath();
        gfx.fillPath();
    }

    private drawCrackingOverlay(
        gfx: Phaser.GameObjects.Graphics,
        entry: GlassPlatformEntry,
    ): void {
        const progress = Math.min(1, entry.elapsedMs / this.crackDurationMs);
        const amplitude = 1.2 + progress * 1.8;
        const jitterX = Math.sin(entry.elapsedMs * 0.085) * amplitude;

        const left = entry.left + jitterX;
        const slabTop = entry.top + GLASS_SLAB_TOP_OFFSET;
        const slabMidY = slabTop + GLASS_SLAB_HEIGHT * 0.5;
        const slabBottom = slabTop + GLASS_SLAB_HEIGHT;
        const originX = left + entry.width * entry.impactRatioX;

        // Stress glow + brief impact flash on initial landing
        const flashAlpha =
            entry.elapsedMs < 130 ? (1 - entry.elapsedMs / 130) * 0.65 : 0;
        const stressAlpha = 0.14 + progress * 0.22 + flashAlpha;
        gfx.fillStyle(0xe0faff, Math.min(0.85, stressAlpha));
        gfx.fillRect(left + 2, slabTop, entry.width - 4, GLASS_SLAB_HEIGHT);

        // Stage 1 cracks: main jagged fracture branches from the impact point
        const branches: Array<Array<{ x: number; y: number }>> = [
            [
                { x: originX, y: slabTop },
                { x: originX - 8, y: slabTop + 6 },
                { x: originX - 18, y: slabMidY + 2 },
                { x: Math.max(left + 4, originX - 28), y: slabBottom },
            ],
            [
                { x: originX, y: slabTop },
                { x: originX + 7, y: slabTop + 7 },
                { x: originX + 17, y: slabMidY + 3 },
                {
                    x: Math.min(left + entry.width - 4, originX + 27),
                    y: slabBottom,
                },
            ],
            [
                { x: originX, y: slabTop + 2 },
                { x: originX - 3, y: slabMidY + 1 },
                { x: originX + 4, y: slabBottom },
            ],
        ];

        // Stage 2 cracks (past 50%): denser secondary web right before shattering
        if (progress >= 0.45) {
            branches.push(
                [
                    { x: Math.max(left + 6, originX - 14), y: slabTop + 1 },
                    { x: Math.max(left + 8, originX - 22), y: slabMidY },
                    { x: Math.max(left + 4, originX - 16), y: slabBottom },
                ],
                [
                    {
                        x: Math.min(left + entry.width - 6, originX + 14),
                        y: slabTop + 1,
                    },
                    {
                        x: Math.min(left + entry.width - 8, originX + 24),
                        y: slabMidY - 1,
                    },
                    {
                        x: Math.min(left + entry.width - 4, originX + 18),
                        y: slabBottom,
                    },
                ],
                [
                    { x: left + 10, y: slabMidY },
                    { x: left + entry.width * 0.5, y: slabMidY + 3 },
                    { x: left + entry.width - 10, y: slabMidY - 2 },
                ],
            );
        }

        // Draw dark teal crack core + offset crisp white refraction highlight
        for (const pts of branches) {
            gfx.lineStyle(2.5, 0x0e4f66, 0.92);
            gfx.beginPath();
            gfx.moveTo(pts[0].x, pts[0].y);
            for (let i = 1; i < pts.length; i++) {
                gfx.lineTo(pts[i].x, pts[i].y);
            }
            gfx.strokePath();

            gfx.lineStyle(1.2, 0xffffff, 0.85);
            gfx.beginPath();
            gfx.moveTo(pts[0].x + 1, pts[0].y + 1);
            for (let i = 1; i < pts.length; i++) {
                gfx.lineTo(pts[i].x + 1, pts[i].y + 1);
            }
            gfx.strokePath();
        }
    }
}

