import { describe, expect, test, vi } from 'vitest';

vi.mock('phaser', () => ({
    Math: {
        Clamp: (value: number, min: number, max: number) =>
            Math.max(min, Math.min(max, value)),
    },
    Physics: {
        Arcade: {
            Events: {
                WORLD_STEP: 'worldstep',
            },
        },
    },
}));

import { TilemapCollider } from '../TilemapCollider';
import { GlassPlatformManager } from '../GlassPlatformManager';
import { JUMP_PAD_LAUNCH_VELOCITY_Y, JumpPadManager } from '../JumpPadManager';
import type { LoadedLevel } from '../LevelLoader';

interface TestTileSpec {
    index: number;
    left: number;
    top: number;
    size?: number;
}

function runWorldStep(options: {
    prevX: number;
    prevY: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
    width?: number;
    height?: number;
    tiles: TestTileSpec[];
    onSolidCollide?: (body: {
        position: { x: number; y: number };
        velocity: { x: number; y: number };
        height: number;
        blocked: { down: boolean; left: boolean; right: boolean; up: boolean; none: boolean };
    }) => void;
}) {
    const stepHandlers: Array<() => void> = [];
    const width = options.width ?? 62;
    const height = options.height ?? 112;

    const body = {
        enable: true,
        width,
        height,
        prev: { x: options.prevX, y: options.prevY },
        position: { x: options.x, y: options.y },
        velocity: { x: options.vx, y: options.vy },
        blocked: { none: true, up: false, down: false, left: false, right: false },
        touching: { none: true, up: false, down: false, left: false, right: false },
        get right() {
            return this.position.x + this.width;
        },
        get bottom() {
            return this.position.y + this.height;
        },
        deltaX() {
            return this.position.x - this.prev.x;
        },
        deltaY() {
            return this.position.y - this.prev.y;
        },
        updateCenter: vi.fn(),
    };

    const scene = {
        physics: {
            world: {
                on: vi.fn((_ev: string, fn: () => void, ctx: unknown) => {
                    stepHandlers.push(fn.bind(ctx));
                }),
                off: vi.fn(),
                collide: vi.fn(() => {
                    options.onSolidCollide?.(body);
                }),
            },
        },
    };

    const mappedTiles = options.tiles.map((t) => {
        const size = t.size ?? 64;
        return {
            index: t.index,
            x: Math.floor(t.left / size),
            y: Math.floor(t.top / size),
            getLeft: () => t.left,
            getRight: () => t.left + size,
            getTop: () => t.top,
            getBottom: () => t.top + size,
        };
    });

    const tileGrid = new Map<string, (typeof mappedTiles)[number]>();
    for (const mt of mappedTiles) {
        tileGrid.set(`${mt.x},${mt.y}`, mt);
    }

    const level = {
        solidGids: [1, 2, 3],
        collidingLayers: [
            {
                getTilesWithinWorldXY: vi.fn(() => mappedTiles),
                getTileAt: vi.fn((tx: number, ty: number) => tileGrid.get(`${tx},${ty}`) ?? null),
            },
        ],
        rampLeftGids: new Set([23]),
        rampRightGids: new Set([22]),
        ceilingRampLeftGids: new Set([31]),
        ceilingRampRightGids: new Set([32]),
        oneWayGids: new Set([37, 38, 39, 40]),
    } as unknown as LoadedLevel;

    new TilemapCollider(scene as never, { body } as never, level);
    for (const handler of stepHandlers) {
        handler();
    }

    return body;
}

        describe('TilemapCollider ramps & ceiling slopes', () => {
            test('jumping upward into a ceiling ramp stops at ceilY while keeping horizontal momentum', () => {
                // Ceiling ramp '/' (32) at x=1152..1216, y=1088..1152 -> at x=1184, ceilY = 1120.
                const body = runWorldStep({
                    prevX: 1178,
                    prevY: 1130,
                    x: 1184,
                    y: 1114,
                    vx: 380,
                    vy: -800,
                    tiles: [{ index: 32, left: 1152, top: 1088 }],
                });

                expect(body.position.y).toBe(1120);
                // Horizontal speed is preserved, and upward vy glides along the 45-degree slope (-380)
                expect(body.velocity.x).toBe(380);
                expect(body.velocity.y).toBe(-380);
                expect(body.blocked.up).toBe(true);
            });

                test('airborne sideways hit against a ceiling ramp glides smoothly without killing horizontal speed', () => {
                    // Moving left in mid-air into '/' ceiling ramp (32): glides down to ceilY keeping vx=-380
                    const body = runWorldStep({
                        prevX: 1184,
                        prevY: 1120,
                        x: 1178,
                        y: 1120,
                        vx: -380,
                        vy: 0,
                        tiles: [{ index: 32, left: 1152, top: 1088 }],
                    });

                    expect(body.position.y).toBe(1126);
                    expect(body.velocity.x).toBe(-380);
                });

                test('grounded wedge under a ceiling ramp pushes horizontally out instead of shoving through the floor', () => {
                    // Floor at y=1600 keeps body.position.y = 1488 (blocked.down = true);
                    // ceiling ramp '/' (32) at (1152, 1440..1504) has ceilY=1488 at x=1168 and ceilY=1494 at x=1162.
                    const body = runWorldStep({
                        prevX: 1168,
                        prevY: 1488,
                        x: 1162,
                        y: 1488,
                        vx: -380,
                        vy: 20,
                        tiles: [{ index: 32, left: 1152, top: 1440 }],
                        onSolidCollide: (b) => {
                            if (b.position.y + b.height >= 1600) {
                                b.position.y = 1600 - b.height;
                                b.blocked.down = true;
                                b.blocked.none = false;
                            }
                        },
                    });

                    // Stays on top of floor (y=1488) and pushes X right out of the wedge (x=1168)
                    expect(body.position.y).toBe(1488);
                    expect(body.position.x).toBe(1168);
                    expect(body.blocked.left).toBe(true);
                });

                    test('connected ramp beam (floor ramp adjacent to ceiling ramp) does not trigger fake internal back-walls', () => {
                        // '/' ramp (23) at (1088, 1088) with adjacent 'r' ceiling ramp (32) at (1152, 1088).
                        // Descending left across x=1152 seam must NOT zero velocity.x on an internal back-wall.
                        const body = runWorldStep({
                            prevX: 1151,
                            prevY: 980,
                            x: 1145,
                            y: 984,
                            vx: -380,
                            vy: 20,
                            tiles: [
                                { index: 23, left: 1088, top: 1088 },
                                { index: 32, left: 1152, top: 1088 },
                            ],
                        });

                        expect(body.velocity.x).toBe(-380);
                        expect(body.blocked.left).toBe(false);
                    });
                });

describe('TilemapCollider one-way platforms', () => {
    test('allows jumping upward through a one-way platform from below', () => {
        const body = runWorldStep({
            prevX: 641,
            prevY: 540,
            x: 641,
            y: 520,
            vx: 0,
            vy: -800,
            tiles: [{ index: 37, left: 640, top: 512 }],
        });

        expect(body.position.y).toBe(520);
        expect(body.velocity.y).toBe(-800);
        expect(body.blocked.up).toBe(false);
        expect(body.blocked.down).toBe(false);
    });

    test('passes through from the side or partway inside without snagging or snapping up', () => {
        const body = runWorldStep({
            prevX: 576,
            prevY: 440,
            x: 590,
            y: 446,
            vx: 380,
            vy: 150,
            tiles: [{ index: 38, left: 640, top: 512 }],
        });

        expect(body.position.x).toBe(590);
        expect(body.position.y).toBe(446);
        expect(body.velocity.x).toBe(380);
        expect(body.velocity.y).toBe(150);
        expect(body.blocked.right).toBe(false);
        expect(body.blocked.down).toBe(false);
    });

    test('lands cleanly on top when falling from above', () => {
        const body = runWorldStep({
            prevX: 641,
            prevY: 394,
            x: 641,
            y: 406,
            vx: 120,
            vy: 300,
            tiles: [{ index: 40, left: 640, top: 512 }],
        });

        expect(body.position.y).toBe(400);
        expect(body.velocity.y).toBe(0);
        expect(body.velocity.x).toBe(120);
        expect(body.blocked.down).toBe(true);
        expect(body.touching.down).toBe(true);
    });

    test('glass platform cracks on landing, shatters after 500ms, and restores on reset', () => {
        const glassTile = {
            index: 40,
            x: 10,
            y: 8,
            visible: true,
            getLeft: () => 640,
            getRight: () => 704,
            getTop: () => 512,
            getBottom: () => 576,
        };
        const layer = {
            getTilesWithinWorldXY: vi.fn(() => [glassTile]),
            getTileAt: vi.fn(() => glassTile),
            forEachTile: vi.fn((cb: (t: typeof glassTile) => void) => cb(glassTile)),
        };
        const level = {
            solidGids: [1],
            collidingLayers: [layer],
            rampLeftGids: new Set<number>(),
            rampRightGids: new Set<number>(),
            ceilingRampLeftGids: new Set<number>(),
            ceilingRampRightGids: new Set<number>(),
            oneWayGids: new Set([37, 38, 39]),
            glassGids: new Set([40]),
        } as unknown as LoadedLevel;

        const stepHandlers: Array<() => void> = [];
        const scene = {
            physics: {
                world: {
                    on: vi.fn((_ev: string, fn: () => void, ctx: unknown) => {
                        stepHandlers.push(fn.bind(ctx));
                    }),
                    off: vi.fn(),
                    collide: vi.fn(),
                },
            },
        };
        const body = {
            enable: true,
            width: 62,
            height: 112,
            prev: { x: 641, y: 394 },
            position: { x: 641, y: 406 },
            velocity: { x: 0, y: 300 },
            blocked: { none: true, up: false, down: false, left: false, right: false },
            touching: { none: true, up: false, down: false, left: false, right: false },
            get right() { return this.position.x + this.width; },
            get bottom() { return this.position.y + this.height; },
            deltaX() { return this.position.x - this.prev.x; },
            deltaY() { return this.position.y - this.prev.y; },
            updateCenter: vi.fn(),
        };

        const glass = new GlassPlatformManager(scene as never, level, 500);
        new TilemapCollider(scene as never, { body } as never, level, undefined, {
            onGlassContact: (tiles, cx) => glass.notifySteppedOn(tiles, cx),
            onJumpOff: () => glass.notifyJumpOff(),
        });

        // Land on intact glass -> snaps to top and starts cracking
        stepHandlers.forEach((h) => h());
        expect(body.position.y).toBe(400);
        expect(glass.getStatus(glassTile as never)).toBe('cracking');
        expect(glassTile.visible).toBe(true);

        // After 500ms -> shatters and hides tile
        glass.update(500, true, false);
        expect(glass.getStatus(glassTile as never)).toBe('broken');
        expect(glassTile.visible).toBe(false);

        // Broken glass no longer supports player
        body.prev.y = 394;
        body.position.y = 406;
        body.velocity.y = 300;
        body.blocked.down = false;
        stepHandlers.forEach((h) => h());
        expect(body.position.y).toBe(406);
        expect(body.blocked.down).toBe(false);

        // Reset restores intact glass
        glass.reset();
        expect(glass.getStatus(glassTile as never)).toBe('intact');
        expect(glassTile.visible).toBe(true);
    });

    test('jumping off a cracking glass platform shatters it immediately', () => {
        const glassTile = {
            index: 40,
            x: 10,
            y: 8,
            visible: true,
            getLeft: () => 640,
            getRight: () => 704,
            getTop: () => 512,
            getBottom: () => 576,
        };
        const layer = {
            getTilesWithinWorldXY: vi.fn(() => [glassTile]),
            getTileAt: vi.fn(() => glassTile),
            forEachTile: vi.fn((cb: (t: typeof glassTile) => void) => cb(glassTile)),
        };
        const level = {
            solidGids: [1],
            collidingLayers: [layer],
            rampLeftGids: new Set<number>(),
            rampRightGids: new Set<number>(),
            ceilingRampLeftGids: new Set<number>(),
            ceilingRampRightGids: new Set<number>(),
            oneWayGids: new Set<number>(),
            glassGids: new Set([40]),
        } as unknown as LoadedLevel;

        const glass = new GlassPlatformManager({} as never, level, 500);
        glass.notifySteppedOn([glassTile as never], 672);
        expect(glass.getStatus(glassTile as never)).toBe('cracking');

        glass.notifyJumpOff();
        expect(glass.getStatus(glassTile as never)).toBe('broken');
        expect(glassTile.visible).toBe(false);
    });

    test('jump pad launches player upward ~5 tiles, animates spring extension, and retracts', () => {
        const padTile = {
            index: 41,
            x: 10,
            y: 8,
            visible: true,
            getLeft: () => 640,
            getRight: () => 704,
            getTop: () => 512,
            getBottom: () => 576,
        };
        const layer = {
            forEachTile: vi.fn((cb: (t: typeof padTile) => void) => cb(padTile)),
        };
        const level = {
            collidingLayers: [layer],
            jumpPadGids: new Set([41]),
        } as unknown as LoadedLevel;

        const body = {
            enable: true,
            width: 62,
            height: 112,
            position: { x: 641, y: 464 }, // bottom = 576, standing directly on jump pad
            velocity: { x: 0, y: 0 },
            blocked: { down: true },
            touching: { down: true },
            setVelocityY: vi.fn(function (this: { velocity: { y: number } }, vy: number) {
                this.velocity.y = vy;
            }),
        };

        const pads = new JumpPadManager({} as never, level);
        expect(pads.getExtension(0)).toBe(0);

        // Launches player upward and pops spring open
        expect(pads.checkPlayerLaunch({ body } as never)).toBe(true);
        expect(body.setVelocityY).toHaveBeenCalledWith(-JUMP_PAD_LAUNCH_VELOCITY_Y);
        expect(body.velocity.y).toBe(-JUMP_PAD_LAUNCH_VELOCITY_Y);
        expect(pads.getExtension(0)).toBeGreaterThan(0);

        // Extends to peak around 90ms and retracts back to 0 by 500ms
        pads.update(90, false);
        expect(pads.getExtension(0)).toBeGreaterThanOrEqual(1);
        pads.update(400, false);
        expect(pads.getExtension(0)).toBe(0);
    });
});
