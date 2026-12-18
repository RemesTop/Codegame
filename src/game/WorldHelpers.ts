import * as Phaser from "phaser";
import { JumpPadManager } from "./JumpPadManager";
import { LevelLoader, LoadedLevel } from "./LevelLoader";
import { Player } from "./Player";
import { GlassPlatformManager } from "./GlassPlatformManager";

export interface KeycardEntity {
    sprite: Phaser.GameObjects.Image;
    baseY: number;
    collected: boolean;
}

export interface DoorEntity {
    sprite: Phaser.Physics.Arcade.Image;
    collider: Phaser.Physics.Arcade.Collider;
    isOpen: boolean;
}

export interface TeleportBeamBar {
    rect: Phaser.GameObjects.Rectangle;
    baseY: number;
    riseHeight: number;
    progress: number;
}

/**
 * Preloads the shared world, interactable, player, and tileset textures used by
 * both the main Game scene and InstructionDemoScene.
 */
export function preloadWorldAssets(scene: Phaser.Scene): void {
    scene.load.setPath("assets");
    scene.load.image("bg-sky", "backgrounds/bg_neon_SKY.png");
    scene.load.image("bg-city", "backgrounds/bg_blue_CITY.png");
    scene.load.image("keycard", "/tiles/keycard1.png");
    scene.load.image("door-closed", "/tiles/Locked-door-1.png");
    scene.load.image("door-open", "/tiles/Locked-door-2.png");
    scene.load.image("goal-teleport", "/tiles/teleport1.png");
    Player.preload(scene);
    LevelLoader.preload(scene);
    JumpPadManager.preload(scene);
    GlassPlatformManager.preload(scene);
}

/**
 * Spawns the 4 rising holographic bars over the goal teleporter.
 */
export function spawnGoalTeleportBars(
    scene: Phaser.Scene,
    goalX: number,
    goalY: number,
): TeleportBeamBar[] {
    if (!scene.add?.rectangle) return [];

    const bars: TeleportBeamBar[] = [];
    const barCount = 4;
    const barWidth = 48;
    const barHeight = 6;
    const baseY = goalY + 22;
    const riseHeight = 72;

    for (let i = 0; i < barCount; i++) {
        const progress = i / barCount;
        const rect = scene.add
            .rectangle(
                Math.round(goalX),
                Math.round(baseY - progress * riseHeight),
                barWidth,
                barHeight,
                0x38bdf8,
                1,
            )
            .setStrokeStyle(2, 0xffffff, 1)
            .setOrigin(0.5, 0.5)
            .setDepth(6);

        bars.push({ rect, baseY, riseHeight, progress });
    }

    return bars;
}

/**
 * Animates the rising goal teleporter bars.
 */
export function updateGoalTeleportBars(
    bars: TeleportBeamBar[],
    delta: number,
): void {
    if (bars.length === 0) return;

    const cycleMs = 1400;
    const step = delta / cycleMs;

    for (const bar of bars) {
        bar.progress = (bar.progress + step) % 1;
        bar.rect.setY(Math.round(bar.baseY - bar.progress * bar.riseHeight));
        bar.rect.setAlpha(bar.progress > 0.8 ? (1 - bar.progress) / 0.2 : 1);
    }
}

/**
 * Destroys all goal teleporter bar game objects.
 */
export function destroyGoalTeleportBars(bars: TeleportBeamBar[]): void {
    for (const bar of bars) {
        bar.rect.destroy();
    }
}

/**
 * Spawns keycard and locked-door entities for a loaded level and attaches door colliders.
 */
export function spawnLevelInteractables(
    scene: Phaser.Scene,
    player: Player,
    loaded: LoadedLevel,
): { keycards: KeycardEntity[]; doors: DoorEntity[] } {
    const keycards: KeycardEntity[] = [];
    const doors: DoorEntity[] = [];

    for (const kc of loaded.keycards) {
        const sprite = scene.add
            .image(kc.x, kc.y, "keycard")
            .setOrigin(0.5, 0.5)
            .setDepth(6);
        keycards.push({ sprite, baseY: kc.y, collected: false });
    }

    for (const door of loaded.doors) {
        const sprite = scene.physics.add
            .staticImage(door.x, door.y, "door-closed")
            .setOrigin(0.5, 0.5)
            .setDepth(4);
        sprite.refreshBody();

        const entity: DoorEntity = {
            sprite,
            collider: null as unknown as Phaser.Physics.Arcade.Collider,
            isOpen: false,
        };

        entity.collider = scene.physics.add.collider(
            player,
            sprite,
            undefined,
            () => !entity.isOpen,
            scene,
        );

        doors.push(entity);
    }

    return { keycards, doors };
}

/**
 * Resets all keycards and doors back to their initial uncollected/locked state.
 */
export function resetLevelInteractables(
    keycards: KeycardEntity[],
    doors: DoorEntity[],
): void {
    for (const kc of keycards) {
        kc.collected = false;
        kc.sprite.setVisible(true);
        kc.sprite.setY(kc.baseY);
    }

    for (const door of doors) {
        door.isOpen = false;
        door.sprite.setTexture("door-closed");
        const body = door.sprite
            .body as Phaser.Physics.Arcade.StaticBody | null;
        if (body) {
            body.enable = true;
        }
    }
}

/**
 * Destroys all keycard sprites and door sprites/colliders.
 */
export function destroyLevelInteractables(
    keycards: KeycardEntity[],
    doors: DoorEntity[],
): void {
    for (const kc of keycards) {
        kc.sprite.destroy();
    }

    for (const door of doors) {
        door.collider.destroy();
        door.sprite.destroy();
    }
}

/**
 * Animates uncollected keycards with a gentle vertical bob.
 */
export function updateKeycardBob(
    keycards: KeycardEntity[],
    time: number,
): void {
    for (const kc of keycards) {
        if (!kc.collected) {
            kc.sprite.setY(kc.baseY + Math.sin(time / 350) * 6);
        }
    }
}

/**
 * Returns the detect() target type(s) under the given world pixel position.
 */
export function getHoveredTypesAt(
    level: LoadedLevel | null,
    worldX: number,
    worldY: number,
    goalMarker: Phaser.GameObjects.Image | null,
    keycards: KeycardEntity[],
    doors: DoorEntity[],
): string[] {
    const types: string[] = [];
    const addType = (t: string) => {
        if (!types.includes(t)) types.push(t);
    };

    if (goalMarker?.getBounds().contains(worldX, worldY)) {
        addType("goal");
    }

    for (const kc of keycards) {
        if (!kc.collected && kc.sprite.getBounds().contains(worldX, worldY)) {
            addType("key");
        }
    }

    for (const door of doors) {
        if (!door.isOpen && door.sprite.getBounds().contains(worldX, worldY)) {
            addType("door");
        }
    }

    if (level) {
        const tileW = level.map.tileWidth || 64;
        const tileH = level.map.tileHeight || 64;
        const col = Math.floor(worldX / tileW);
        const row = Math.floor(worldY / tileH);
        const solidSet = new Set(level.solidGids);

        for (const layer of level.collidingLayers) {
            const tile = layer.getTileAt?.(col, row);
            if (!tile || tile.index < 0) continue;

            if (
                solidSet.has(tile.index) ||
                level.rampLeftGids.has(tile.index) ||
                level.rampRightGids.has(tile.index) ||
                level.ceilingRampLeftGids.has(tile.index) ||
                level.ceilingRampRightGids.has(tile.index)
            ) {
                addType("ground");
            } else if (level.oneWayGids?.has(tile.index)) {
                addType("platform");
                addType("ground");
            } else if (
                level.glassGids?.has(tile.index) &&
                tile.visible !== false
            ) {
                addType("glass");
                addType("platform");
                addType("ground");
            } else if (level.jumpPadGids?.has(tile.index)) {
                addType("jump-pad");
            } else if (level.dangerGids?.has(tile.index)) {
                addType("danger");
            }
        }
    }

    return types;
}

/**
 * Checks whether the player's hitbox overlaps any 'danger' tile on a colliding layer.
 */
export function isPlayerTouchingDangerTile(
    player: Player | null | undefined,
    level: LoadedLevel | null | undefined,
): boolean {
    if (!player || !level || !level.dangerGids || level.dangerGids.size === 0) {
        return false;
    }

    const body = player.body as Phaser.Physics.Arcade.Body | null;
    let left: number;
    let top: number;
    let width: number;
    let height: number;

    if (body) {
        left = body.position.x;
        top = body.position.y;
        width = body.width;
        height = body.height;
    } else {
        const bounds = player.getBounds();
        left = bounds.left;
        top = bounds.top;
        width = bounds.width;
        height = bounds.height;
    }

    const right = left + width;
    const bottom = top + height;
    const topExtend = 2;
    const sideInset = 6;
    const bottomInset = 6;

    for (const layer of level.collidingLayers) {
        const tiles = layer.getTilesWithinWorldXY(
            left,
            top,
            width,
            height + topExtend,
            { isNotEmpty: true },
        );
        for (const tile of tiles) {
            if (!level.dangerGids.has(tile.index)) continue;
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

