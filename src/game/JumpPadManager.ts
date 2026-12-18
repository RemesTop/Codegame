import * as Phaser from "phaser";
import { LoadedLevel } from "./LevelLoader";

const JUMP_PAD_TEXTURES: ReadonlyArray<{ key: string; path: string }> = [
    { key: "jump-pad-base", path: "tiles/jump-pad-base.png" },
    { key: "jump-pad-head", path: "tiles/jump-pad-head.png" },
    { key: "jump-pad-leftarm", path: "tiles/jump-pad-leftarm.png" },
    { key: "jump-pad-rightarm", path: "tiles/jump-pad-rightarm.png" },
];

/**
 * Upward launch velocity (px/s) for a 5-tile (320px) jump under gravity.y = 1400:
 * v = sqrt(2 * 1400 * 343) = 980 px/s (gives ~5.36 tiles theoretical apex so
 * discrete 60Hz steps cleanly reach and clear a 5-tile ledge).
 */
export const JUMP_PAD_LAUNCH_VELOCITY_Y = 980;

const HEAD_RETRACT_OFFSET_Y = 33;
const ARM_PIVOT_Y_RATIO = 60 / 64;
const TRIGGER_COOLDOWN_MS = 180;
const EXTEND_DURATION_MS = 90;
const HOLD_DURATION_MS = 80;
const RETRACT_DURATION_MS = 260;
const TOTAL_ANIM_MS =
    EXTEND_DURATION_MS + HOLD_DURATION_MS + RETRACT_DURATION_MS;
const JUMP_PAD_SFX = {
    key: "jump-pad-sfx",
    path: "sound/Jump_pad.wav",
};

interface JumpPadEntity {
    tile: Phaser.Tilemaps.Tile;
    left: number;
    top: number;
    width: number;
    height: number;
    centerX: number;
    centerY: number;
    base: Phaser.GameObjects.Image | null;
    head: Phaser.GameObjects.Image | null;
    leftArm: Phaser.GameObjects.Image | null;
    rightArm: Phaser.GameObjects.Image | null;
    extension: number;
    isAnimating: boolean;
    animElapsedMs: number;
    cooldownMs: number;
}

/**
 * Manages mechanical scissor-lift jump pads (TilesetV1 local index 40):
 * - Replaces static tile 40 visuals with a 4-part animated rig (base, left/right scissor arms, head).
 * - Launches the player upward ~5 tiles when stepping or falling onto the pad.
 * - Springs open on launch and smoothly retracts back to rest.
 */
export class JumpPadManager {
    private pads: JumpPadEntity[] = [];

    /**
     * Preloads the 4 modular jump-pad textures.
     * Expects `scene.load.setPath('assets')` to already be configured.
     */
    public static preload(scene: Phaser.Scene): void {
        if (scene?.load?.image) {
            for (const tex of JUMP_PAD_TEXTURES) {
                if (!scene.textures?.exists?.(tex.key)) {
                    scene.load.image(tex.key, tex.path);
                }
            }
        }

        if (
            scene?.load?.audio &&
            !scene.cache?.audio?.exists?.(JUMP_PAD_SFX.key)
        ) {
            scene.load.audio(JUMP_PAD_SFX.key, JUMP_PAD_SFX.path);
        }
    }
    private readonly scene: Phaser.Scene;

    constructor(scene: Phaser.Scene, level: LoadedLevel) {
        this.scene = scene;
        const jumpPadGids = level.jumpPadGids;
        if (!jumpPadGids || jumpPadGids.size === 0) {
            return;
        }

        const hasSprites =
            typeof scene.add?.image === "function" &&
            Boolean(scene.textures?.exists?.("jump-pad-base")) &&
            Boolean(scene.textures?.exists?.("jump-pad-head")) &&
            Boolean(scene.textures?.exists?.("jump-pad-leftarm")) &&
            Boolean(scene.textures?.exists?.("jump-pad-rightarm"));

        for (const layer of level.collidingLayers) {
            if (typeof layer.forEachTile !== "function") continue;

            layer.forEachTile((tile) => {
                if (!tile || !jumpPadGids.has(tile.index)) return;

                const left = tile.getLeft();
                const top = tile.getTop();
                const width = tile.getRight() - left || 64;
                const height = tile.getBottom() - top || 64;
                const centerX = left + width / 2;
                const centerY = top + height / 2;

                let base: Phaser.GameObjects.Image | null = null;
                let head: Phaser.GameObjects.Image | null = null;
                let leftArm: Phaser.GameObjects.Image | null = null;
                let rightArm: Phaser.GameObjects.Image | null = null;

                if (hasSprites) {
                    tile.visible = false;
                    const armPivotY = top + height * ARM_PIVOT_Y_RATIO;

                    rightArm = scene.add
                        .image(centerX, armPivotY, "jump-pad-rightarm")
                        .setOrigin(0.5, ARM_PIVOT_Y_RATIO)
                        .setDepth(6);
                    leftArm = scene.add
                        .image(centerX, armPivotY, "jump-pad-leftarm")
                        .setOrigin(0.5, ARM_PIVOT_Y_RATIO)
                        .setDepth(6.1);
                    head = scene.add
                        .image(centerX, centerY, "jump-pad-head")
                        .setOrigin(0.5, 0.5)
                        .setDepth(6.2);
                    base = scene.add
                        .image(centerX, centerY, "jump-pad-base")
                        .setOrigin(0.5, 0.5)
                        .setDepth(6.3);
                }

                const pad: JumpPadEntity = {
                    tile,
                    left,
                    top,
                    width,
                    height,
                    centerX,
                    centerY,
                    base,
                    head,
                    leftArm,
                    rightArm,
                    extension: 0,
                    isAnimating: false,
                    animElapsedMs: 0,
                    cooldownMs: 0,
                };
                this.applyExtension(pad, 0);
                this.pads.push(pad);
            });
        }
    }

    /**
     * Checks if the player overlaps any jump pad trigger zone while walking or falling,
     * launching them upward ~5 tiles and triggering the spring animation.
     */
    public checkPlayerLaunch(player: Phaser.Physics.Arcade.Sprite): boolean {
        if (this.pads.length === 0) return false;

        const body = player.body as Phaser.Physics.Arcade.Body | null;
        if (!body || !body.enable || body.velocity.y < 0) {
            return false;
        }

        const pLeft = body.position.x;
        const pRight = pLeft + body.width;
        const pTop = body.position.y;
        const pBottom = pTop + body.height;

        for (const pad of this.pads) {
            if (pad.cooldownMs > 0) continue;

            // Trigger zone covers the bottom 28px of the 64x64 tile where the pad rests
            const trigLeft = pad.left + 6;
            const trigRight = pad.left + pad.width - 6;
            const trigTop = pad.top + pad.height - 28;
            const trigBottom = pad.top + pad.height;

            if (
                pRight > trigLeft &&
                pLeft < trigRight &&
                pBottom > trigTop &&
                pTop < trigBottom
            ) {
                body.setVelocityY(-JUMP_PAD_LAUNCH_VELOCITY_Y);
                body.blocked.down = false;
                body.touching.down = false;

                pad.cooldownMs = TRIGGER_COOLDOWN_MS;
                pad.isAnimating = true;
                pad.animElapsedMs = 0;
                this.applyExtension(pad, 0.35);

                if (this.scene.cache?.audio?.exists?.(JUMP_PAD_SFX.key)) {
                    this.scene.sound?.play(JUMP_PAD_SFX.key, { volume: 0.3 });
                }
                return true;
            }
        }

        return false;
    }

    /**
     * Advances launch cooldowns and scissor-lift spring animations.
     */
    public update(delta: number, isPaused: boolean = false): void {
        if (isPaused || this.pads.length === 0) return;

        for (const pad of this.pads) {
            if (pad.cooldownMs > 0) {
                pad.cooldownMs = Math.max(0, pad.cooldownMs - delta);
            }

            if (!pad.isAnimating) continue;

            pad.animElapsedMs += delta;

            if (pad.animElapsedMs <= EXTEND_DURATION_MS) {
                // Fast snap upward with slight mechanical overshoot (0 -> 1.08)
                const t = pad.animElapsedMs / EXTEND_DURATION_MS;
                const eased = 1 - Math.pow(1 - t, 3);
                this.applyExtension(pad, eased * 1.08);
            } else if (
                pad.animElapsedMs <=
                EXTEND_DURATION_MS + HOLD_DURATION_MS
            ) {
                // Settle from overshoot 1.08 -> 1.0
                const t =
                    (pad.animElapsedMs - EXTEND_DURATION_MS) / HOLD_DURATION_MS;
                this.applyExtension(pad, 1.08 - 0.08 * t);
            } else if (pad.animElapsedMs < TOTAL_ANIM_MS) {
                // Smoothly retract 1.0 -> 0
                const t =
                    (pad.animElapsedMs -
                        EXTEND_DURATION_MS -
                        HOLD_DURATION_MS) /
                    RETRACT_DURATION_MS;
                const eased =
                    t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
                this.applyExtension(pad, 1 - eased);
            } else {
                pad.isAnimating = false;
                pad.animElapsedMs = 0;
                this.applyExtension(pad, 0);
            }
        }
    }

    /**
     * Resets all jump pads to their resting compressed pose.
     */
    public reset(): void {
        for (const pad of this.pads) {
            pad.isAnimating = false;
            pad.animElapsedMs = 0;
            pad.cooldownMs = 0;
            this.applyExtension(pad, 0);
        }
    }

    /**
     * Returns the current extension (0 = resting, ~1 = extended) for a pad index (for tests).
     */
    public getExtension(index: number): number | undefined {
        return this.pads[index]?.extension;
    }

    public destroy(): void {
        for (const pad of this.pads) {
            pad.base?.destroy();
            pad.head?.destroy();
            pad.leftArm?.destroy();
            pad.rightArm?.destroy();
        }
        this.pads = [];
    }

    private applyExtension(pad: JumpPadEntity, extension: number): void {
        pad.extension = extension;
        const headOffsetY = HEAD_RETRACT_OFFSET_Y * (1 - extension);
        pad.head?.setY(pad.centerY + headOffsetY);

        const armScaleY = Math.max(0.01, extension);
        const showArms = extension > 0.04;
        pad.leftArm?.setScale(1, armScaleY);
        pad.leftArm?.setVisible(showArms);
        pad.rightArm?.setScale(1, armScaleY);
        pad.rightArm?.setVisible(showArms);
    }
}

