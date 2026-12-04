import * as Phaser from 'phaser';
import {
    getLevelDefinition,
    LevelDefinition,
    loadLevelMapData,
    TiledLayerJson,
    TiledProperty,
    TILESETS,
} from './Levels/levels';

export interface GoalRegion {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface KeycardSpawn {
    /** Center X of the 32x32 keycard (from Tiled Point object). */
    x: number;
    /** Center Y of the 32x32 keycard (from Tiled Point object). */
    y: number;
}

export interface DoorSpawn {
    /** Center X of the 32x64 door (from Tiled Point at center of bottom tile). */
    x: number;
    /** Center Y of the 32x64 door (bottom-tile center Y minus 16px). */
    y: number;
}

export interface LoadedLevel {
    definition: LevelDefinition;
    map: Phaser.Tilemaps.Tilemap;
    layers: Phaser.Tilemaps.TilemapLayer[];
    collidingLayers: Phaser.Tilemaps.TilemapLayer[];
    solidGids: number[];
    rampLeftGids: Set<number>;
    rampRightGids: Set<number>;
    ceilingRampLeftGids: Set<number>;
    ceilingRampRightGids: Set<number>;
    oneWayGids: Set<number>;
    glassGids: Set<number>;
    jumpPadGids: Set<number>;
    dangerGids: Set<number>;
    spawn: { x: number; y: number };
    goal: GoalRegion | null;
    keycards: KeycardSpawn[];
    doors: DoorSpawn[];
    destroy: () => void;
}

function getPropertyBoolean(
    properties: TiledProperty[] | undefined,
    name: string,
    fallback: boolean
): boolean {
    const match = properties?.find((prop) => prop.name === name);
    if (match && typeof match.value === 'boolean') {
        return match.value;
    }
    return fallback;
}

/**
 * Collects all tile layers from a Tiled map (including nested group layers)
 * in render order, along with whether each layer participates in physics collisions.
 */
function collectTileLayerMeta(
    layers: TiledLayerJson[],
    prefix: string = ''
): Array<{ fullName: string; collides: boolean }> {
    const result: Array<{ fullName: string; collides: boolean }> = [];

    for (const layer of layers) {
        if (layer.type === 'group' && layer.layers) {
            result.push(...collectTileLayerMeta(layer.layers, `${prefix}${layer.name}/`));
        } else if (layer.type === 'tilelayer') {
            result.push({
                fullName: `${prefix}${layer.name}`,
                collides: getPropertyBoolean(layer.properties, 'collides', true),
            });
        }
    }

    return result;
}

function findSpawnFromObjects(
    map: Phaser.Tilemaps.Tilemap,
    fallback: { x: number; y: number }
): { x: number; y: number } {
    for (const objectLayer of map.objects) {
        for (const obj of objectLayer.objects) {
            const objName = (obj.name ?? '').toLowerCase();
            const objType = (obj.type ?? '').toLowerCase();
            if (objName === 'spawn' || objName === 'player' || objType === 'spawn') {
                if (typeof obj.x === 'number' && typeof obj.y === 'number') {
                    return { x: obj.x, y: obj.y };
                }
            }
        }
    }
    return { ...fallback };
}

function findGoalFromObjects(map: Phaser.Tilemaps.Tilemap): GoalRegion | null {
    for (const objectLayer of map.objects) {
        for (const obj of objectLayer.objects) {
            const objName = (obj.name ?? '').toLowerCase();
            const objType = (obj.type ?? '').toLowerCase();
            if (objName === 'goal' || objType === 'goal') {
                if (typeof obj.x === 'number' && typeof obj.y === 'number') {
                    const width = typeof obj.width === 'number' && obj.width > 0 ? obj.width : 0;
                    const height = typeof obj.height === 'number' && obj.height > 0 ? obj.height : 0;
                    if (width > 0 && height > 0) {
                        return {
                            x: obj.x + width / 2,
                            y: obj.y + height / 2,
                            width,
                            height,
                        };
                    }
                    return {
                        x: obj.x,
                        y: obj.y,
                        width: 64,
                        height: 64,
                    };
                }
            }
        }
    }
    return null;
}

/**
 * Extracts key Point objects (name or type 'key').
 * Point position is the center of the 32x32 keycard.
 */
export function findKeycardsFromObjects(map: Phaser.Tilemaps.Tilemap): KeycardSpawn[] {
    const keycards: KeycardSpawn[] = [];
    for (const objectLayer of map.objects) {
        for (const obj of objectLayer.objects) {
            if (obj.point !== true) continue;
            const objName = (obj.name ?? '').toLowerCase();
            const objType = (obj.type ?? '').toLowerCase();
            if (objName === 'key' || objType === 'key') {
                if (typeof obj.x === 'number' && typeof obj.y === 'number') {
                    keycards.push({ x: obj.x, y: obj.y });
                }
            }
        }
    }
    return keycards;
}

/**
 * Extracts locked door Point objects (name or type 'door').
 * Point position is the center of the bottom tile of the 32x64 (2-tile tall) door,
 * so the door's sprite center is shifted up by 16px.
 */
export function findDoorsFromObjects(map: Phaser.Tilemaps.Tilemap): DoorSpawn[] {
    const doors: DoorSpawn[] = [];
    for (const objectLayer of map.objects) {
        for (const obj of objectLayer.objects) {
            if (obj.point !== true) continue;
            const objName = (obj.name ?? '').toLowerCase();
            const objType = (obj.type ?? '').toLowerCase();
            if (objName === 'door' || objType === 'door') {
                if (typeof obj.x === 'number' && typeof obj.y === 'number') {
                    const halfTileH = (map.tileHeight || 64) / 2;
                    doors.push({ x: obj.x, y: obj.y - halfTileH });
                }
            }
        }
    }
    return doors;
}

/**
 * Loads Tiled JSON levels (with embedded tilesets) and 64x64 tilesets into a Phaser scene.
 */
export class LevelLoader {
    /**
     * Preloads all registered tileset textures into Phaser's texture cache.
     * Expects `scene.load.setPath('assets')` to already be configured.
     */
    static preload(scene: Phaser.Scene): void {
        for (const tileset of Object.values(TILESETS)) {
            if (!scene.textures.exists(tileset.textureKey)) {
                scene.load.image(tileset.textureKey, tileset.imagePath);
            }
        }
    }

    /**
     * Instantiates the requested level synchronously when `mapData` is inline.
     */
    static load(scene: Phaser.Scene, levelId: number): LoadedLevel {
        return LevelLoader.loadDefinition(
            scene,
            getLevelDefinition(levelId),
            `level-map-${levelId}`
        );
    }

    /**
     * Lazily fetches the level's Tiled JSON chunk (if not cached yet) and instantiates it.
     */
    static async loadAsync(scene: Phaser.Scene, levelId: number): Promise<LoadedLevel> {
        const definition = getLevelDefinition(levelId);
        const mapData = await loadLevelMapData(levelId);
        return LevelLoader.loadDefinition(
            scene,
            { ...definition, mapData },
            `level-map-${levelId}`
        );
    }

    /**
     * Loads an arbitrary LevelDefinition (used by both main levels and mini instruction demos).
     */
    static loadDefinition(
        scene: Phaser.Scene,
        definition: LevelDefinition,
        cacheKey: string = `level-map-${definition.id}`
    ): LoadedLevel {
        if (!definition.mapData) {
            throw new Error(
                `Level ${definition.id} has no inline mapData; use LevelLoader.loadAsync() instead.`
            );
        }

        if (scene.cache.tilemap.exists(cacheKey)) {
            scene.cache.tilemap.remove(cacheKey);
        }
        scene.cache.tilemap.add(cacheKey, {
            format: Phaser.Tilemaps.Formats.TILED_JSON,
            data: definition.mapData,
        });

        const map = scene.make.tilemap({ key: cacheKey });

        const phaserTilesets: Phaser.Tilemaps.Tileset[] = [];
        const solidGids: number[] = [];
        const rampLeftGids = new Set<number>();
        const rampRightGids = new Set<number>();
        const ceilingRampLeftGids = new Set<number>();
        const ceilingRampRightGids = new Set<number>();
        const oneWayGids = new Set<number>();
        const glassGids = new Set<number>();
        const jumpPadGids = new Set<number>();
        const dangerGids = new Set<number>();

        for (const mapTileset of map.tilesets) {
            const config = TILESETS[mapTileset.name];
            if (!config) {
                throw new Error(`Missing tileset config for "${mapTileset.name}".`);
            }

            const added = map.addTilesetImage(
                mapTileset.name,
                config.textureKey,
                config.tileWidth,
                config.tileHeight,
                config.margin ?? 0,
                config.spacing ?? 0
            );

            if (!added) {
                throw new Error(`Failed to attach tileset image "${config.textureKey}" to map.`);
            }
            phaserTilesets.push(added);

            // Every tile defaults to 'solid' unless overridden in config.tileShapes
            for (let localIndex = 0; localIndex < added.total; localIndex++) {
                const gid = added.firstgid + localIndex;
                const shape = config.tileShapes[localIndex] ?? 'solid';
                if (shape === 'solid') {
                    solidGids.push(gid);
                } else if (shape === 'ramp-left') {
                    rampLeftGids.add(gid);
                } else if (shape === 'ramp-right') {
                    rampRightGids.add(gid);
                } else if (shape === 'ceiling-ramp-left') {
                    ceilingRampLeftGids.add(gid);
                } else if (shape === 'ceiling-ramp-right') {
                    ceilingRampRightGids.add(gid);
                } else if (shape === 'one-way') {
                    oneWayGids.add(gid);
                } else if (shape === 'glass') {
                    glassGids.add(gid);
                } else if (shape === 'jump-pad') {
                    jumpPadGids.add(gid);
                } else if (shape === 'danger') {
                    dangerGids.add(gid);
                }
            }
        }

        const layerMeta = collectTileLayerMeta(definition.mapData.layers);
        const layers: Phaser.Tilemaps.TilemapLayer[] = [];
        const collidingLayers: Phaser.Tilemaps.TilemapLayer[] = [];

        for (const meta of layerMeta) {
            const layer = map.createLayer(meta.fullName, phaserTilesets, 0, 0, false);
            if (!(layer instanceof Phaser.Tilemaps.TilemapLayer)) {
                continue;
            }
            layers.push(layer);

            if (meta.collides) {
                // Only full solid tiles are marked colliding in Phaser's face calculator;
                // 45-degree ramps are handled separately in TilemapCollider.
                if (solidGids.length > 0) {
                    layer.setCollision(solidGids);
                    LevelLoader.cullInternalRampFaces(
                        layer,
                        new Set(solidGids),
                        rampLeftGids,
                        rampRightGids,
                        ceilingRampLeftGids,
                        ceilingRampRightGids
                    );
                }
                collidingLayers.push(layer);
            }
        }

        // Configure physics bounds to match level dimensions while keeping bottom open
        scene.physics.world.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
        scene.physics.world.setBoundsCollision(true, true, true, false);

        // Center maps smaller than the viewport, or allow full scrolling on larger maps
        const zoom = scene.cameras.main.zoom || 1;
        const viewWidth = scene.scale.width / zoom;
        const viewHeight = scene.scale.height / zoom;
        const boundsX = map.widthInPixels < viewWidth ? -(viewWidth - map.widthInPixels) / 2 : 0;
        const boundsY = map.heightInPixels < viewHeight ? -(viewHeight - map.heightInPixels) / 2 : 0;
        scene.cameras.main.setBounds(
            boundsX,
            boundsY,
            Math.max(map.widthInPixels, viewWidth),
            Math.max(map.heightInPixels, viewHeight)
        );

        const spawn = findSpawnFromObjects(map, definition.spawn);
        const goal = findGoalFromObjects(map);
        const keycards = findKeycardsFromObjects(map);
        const doors = findDoorsFromObjects(map);

        return {
            definition,
            map,
            layers,
            collidingLayers,
            solidGids,
            rampLeftGids,
            rampRightGids,
            ceilingRampLeftGids,
            ceilingRampRightGids,
            oneWayGids,
            glassGids,
            jumpPadGids,
            dangerGids,
            spawn,
            goal,
            keycards,
            doors,
            destroy: () => {
                for (const layer of layers) {
                    layer.destroy();
                }
                map.destroy();
            },
        };
    }

    /**
     * Clears hidden internal collision faces on solid tiles where they meet the
     * full-length solid edge of a neighboring 45-degree floor or ceiling ramp,
     * preventing Arcade Physics from snagging on seam corners.
     */
    private static cullInternalRampFaces(
        layer: Phaser.Tilemaps.TilemapLayer,
        solidGids: Set<number>,
        rampLeftGids: Set<number>,
        rampRightGids: Set<number>,
        ceilingRampLeftGids: Set<number>,
        ceilingRampRightGids: Set<number>
    ): void {
        if (typeof layer.forEachTile !== 'function' || typeof layer.getTileAt !== 'function') {
            return;
        }

        const clearFace = (
            tx: number,
            ty: number,
            face: 'faceLeft' | 'faceRight' | 'faceTop' | 'faceBottom'
        ) => {
            const neighbor = layer.getTileAt(tx, ty);
            if (neighbor && solidGids.has(neighbor.index)) {
                neighbor[face] = false;
            }
        };

        layer.forEachTile((tile) => {
            const gid = tile.index;
            if (gid <= 0) return;

            if (rampLeftGids.has(gid)) {
                // '/' ramp has full solid right edge and bottom edge
                clearFace(tile.x + 1, tile.y, 'faceLeft');
                clearFace(tile.x, tile.y + 1, 'faceTop');
            } else if (rampRightGids.has(gid)) {
                // '\' ramp has full solid left edge and bottom edge
                clearFace(tile.x - 1, tile.y, 'faceRight');
                clearFace(tile.x, tile.y + 1, 'faceTop');
            } else if (ceilingRampLeftGids.has(gid)) {
                // Ceiling '\' (solid top-right) has full solid top edge and right edge
                clearFace(tile.x, tile.y - 1, 'faceBottom');
                clearFace(tile.x + 1, tile.y, 'faceLeft');
            } else if (ceilingRampRightGids.has(gid)) {
                // Ceiling '/' (solid top-left) has full solid top edge and left edge
                clearFace(tile.x, tile.y - 1, 'faceBottom');
                clearFace(tile.x - 1, tile.y, 'faceRight');
            }
        });
    }
}
