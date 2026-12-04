/**
 * Collision shape of a single tile within a 64x64 tileset.
 * Any tile not listed in `tileShapes` defaults to `'solid'`.
 * - 'solid': Full 64x64 blocking tile (default).
 * - 'none': Non-colliding pass-through tile.
 * - 'ramp-left': 45-degree floor slope facing left (rises from bottom-left to top-right).
 * - 'ramp-right': 45-degree floor slope facing right (falls from top-left to bottom-right).
 * - 'ceiling-ramp-left': 45-degree upside-down ceiling corner facing left (solid top-right, '\' underside).
 * - 'ceiling-ramp-right': 45-degree upside-down ceiling corner facing right (solid top-left, '/' underside).
 * - 'danger': Full 64x64 hazardous tile that kills the player on contact.
 * - 'brittle': Full 64x64 tile replaced at load time by a brittle block that fades out after being stepped on.
 * - 'one-way': Jump-through platform tile (passable from below and the sides; solid on top when falling from above).
 * - 'glass': Breakable jump-through glass platform (cracks when stepped on, shatters after ~500ms or immediately on jump-off).
 * - 'jump-pad': Mechanical spring pad that launches the player upward ~5 tiles on contact.
 */
export type TileShape =
    | 'solid'
    | 'none'
    | 'ramp-left'
    | 'ramp-right'
    | 'ceiling-ramp-left'
    | 'ceiling-ramp-right'
    | 'danger'
    | 'brittle'
    | 'one-way'
    | 'glass'
    | 'jump-pad';

export interface TilesetConfig {
    /** Tileset name matching the embedded tileset name in Tiled JSON. */
    name: string;
    /** Phaser texture cache key. */
    textureKey: string;
    /** Path relative to public/assets/. */
    imagePath: string;
    tileWidth: number;
    tileHeight: number;
    margin?: number;
    spacing?: number;
    /** Overrides for non-solid tiles (0-based local tile index -> shape). Unlisted tiles default to 'solid'. */
    tileShapes: Record<number, TileShape>;
}

export interface TiledProperty {
    name: string;
    type?: string;
    value: unknown;
}

export interface TiledLayerJson {
    name: string;
    type: string;
    properties?: TiledProperty[];
    layers?: TiledLayerJson[];
}

export interface TiledMapJson {
    layers: TiledLayerJson[];
    [key: string]: unknown;
}

export interface LevelDefinition {
    id: number;
    name: string;
    /** Inline Tiled JSON (used by mini demo levels). Main levels lazy-load via `loadMapData`. */
    mapData?: TiledMapJson;
    /** Lazy loader for main level JSON chunks. */
    loadMapData?: () => Promise<TiledMapJson>;
    spawn: {
        x: number;
        y: number;
    };
    starterCode: string;
}

const LEVEL_1_STARTER_CODE = `//Javascript

//Standard movement functions
//moveRight();  Tells the robot to move in a direction
//moveLeft();
//jump();       Tells the robot to jump
//stop();       Tells the robot to stop

//Use sleep() to time actions


//Runs once when you press run
function start() {
    moveRight();
    
    //Pause the function for 1000ms with sleep(1000)
    sleep(600);
    jump();
    sleep(1400);
    stop();
    sleep(2000);
}

`;

const LEVEL_2_STARTER_CODE = `// Level 2
let counter = 0;

//Track your own variable in the game HUD
//track(something);
track(counter);

function start() {
    moveRight();
    sleep(700);    
    jump();
    sleep(1000);
}

//Runs every 100ms after start() finishes
//Use this function for repeat actions
function update(){
    counter++;
    if (counter > 20) {
        jump();
    }
}
`;

const LEVEL_3_STARTER_CODE = `// Level 3

let timesShocked = 0;

track(timesShocked);

function start() {
    moveRight();
}

function update() {
    //Detect a hazard -30 degrees downwards, 2 tiles ahead (1 tile = 10 units)
    if (detect(-30, 'danger', 20)) {
        stop();     
    }
}

// Force to run this when you press Spacebar
function signal() {
    timesShocked+=1;
}
`;

const LEVEL_4_STARTER_CODE = `// Level 4

function start() {
    moveRight();
}

function update() {

}

// Force to run this when you press Spacebar
function signal() {

}
`;

const LEVEL_5_STARTER_CODE = `// Level 5

function start() {
    moveRight();
}

function update() {

}

// Force to run this when you press Spacebar
function signal() {

}
`;

const LEVEL_6_STARTER_CODE = `// Level 6

function start() {
    moveRight();
}

function update() {

}

// Force to run this when you press Spacebar
function signal() {

}
`;

const LEVEL_7_STARTER_CODE = `// Level 7

function start() {
    moveRight();
}

function update() {

}

// Force to run this when you press Spacebar
function signal() {

}
`;

const LEVEL_8_STARTER_CODE = `// Level 8

function start() {
    moveRight();
}

function update() {

}

// Force to run this when you press Spacebar
function signal() {

}
`;

const LEVEL_9_STARTER_CODE = `// Level 9

function start() {
    moveRight();
}

function update() {

}

// Force to run this when you press Spacebar
function signal() {

}
`;

const LEVEL_10_STARTER_CODE = `// Level 10

function start() {
    moveRight();
}

function update() {

}

// Force to run this when you press Spacebar
function signal() {

}
`;

/**
 * Registry of all 64x64 tilesets available to levels.
 * Add new tilesets here when expanding the game with additional tile art.
 */
export const TILESETS: Record<string, TilesetConfig> = {
    TilesetV1: {
        name: 'TilesetV1',
        textureKey: 'TilesetV1',
        imagePath: 'tiles/TilesetV1.png',
        tileWidth: 64,
        tileHeight: 64,
        margin: 0,
        spacing: 0,
        tileShapes: {
            21: 'ramp-right',
            22: 'ramp-left',
            30: 'ceiling-ramp-left',
            31: 'ceiling-ramp-right',
            36: 'one-way',
            37: 'one-way',
            38: 'one-way',
            39: 'glass',
            40: 'jump-pad',
            43: 'brittle',
            44: 'danger',
        },
    },
};

/**
 * Ordered list of levels in the game.
 * Additional levels can be appended here and wired to a level select menu later.
 */
export const LEVELS: LevelDefinition[] = [
    {
        id: 1,
        name: 'Level 1',
        loadMapData: () => import('./Level-1.json').then((m) => m.default as TiledMapJson),
        spawn: {
            x: 1088,
            y: 768,
        },
        starterCode: LEVEL_1_STARTER_CODE,
    },
    {
        id: 2,
        name: 'Level 2',
        loadMapData: () => import('./Level-2.json').then((m) => m.default as TiledMapJson),
        spawn: {
            x: 352,
            y: 1120,
        },
        starterCode: LEVEL_2_STARTER_CODE,
    },
    {
        id: 3,
        name: 'Level 3',
        loadMapData: () => import('./Level-3.json').then((m) => m.default as TiledMapJson),
        spawn: {
            x: 96,
            y: 160,
        },
        starterCode: LEVEL_3_STARTER_CODE,
    },
    {
        id: 4,
        name: 'Level 4',
        loadMapData: () => import('./Level-4.json').then((m) => m.default as TiledMapJson),
        spawn: {
            x: 96,
            y: 1312,
        },
        starterCode: LEVEL_4_STARTER_CODE,
    },
    {
        id: 5,
        name: 'Level 5',
        loadMapData: () => import('./Level-5.json').then((m) => m.default as TiledMapJson),
        spawn: {
            x: 96,
            y: 288,
        },
        starterCode: LEVEL_5_STARTER_CODE,
    },
    {
        id: 6,
        name: 'Level 6',
        loadMapData: () => import('./Level-6.json').then((m) => m.default as TiledMapJson),
        spawn: {
            x: 96,
            y: 288,
        },
        starterCode: LEVEL_6_STARTER_CODE,
    },
    {
        id: 7,
        name: 'Level 7',
        loadMapData: () => import('./Level-7.json').then((m) => m.default as TiledMapJson),
        spawn: {
            x: 96,
            y: 208,
        },
        starterCode: LEVEL_7_STARTER_CODE,
    },
    {
        id: 8,
        name: 'Level 8',
        loadMapData: () => import('./Level-8.json').then((m) => m.default as TiledMapJson),
        spawn: {
            x: 96,
            y: 208,
        },
        starterCode: LEVEL_8_STARTER_CODE,
    },
    {
        id: 9,
        name: 'Level 9',
        loadMapData: () => import('./Level-9.json').then((m) => m.default as TiledMapJson),
        spawn: {
            x: 96,
            y: 208,
        },
        starterCode: LEVEL_9_STARTER_CODE,
    },
    {
        id: 10,
        name: 'Level 10',
        loadMapData: () => import('./Level-10.json').then((m) => m.default as TiledMapJson),
        spawn: {
            x: 96,
            y: 208,
        },
        starterCode: LEVEL_10_STARTER_CODE,
    },
];

const loadedMapCache = new Map<number, TiledMapJson>();

/**
 * Lazily loads and caches the Tiled JSON data for a level ID.
 */
export async function loadLevelMapData(levelId: number): Promise<TiledMapJson> {
    const cached = loadedMapCache.get(levelId);
    if (cached) return cached;

    const level = getLevelDefinition(levelId);
    if (level.mapData) {
        loadedMapCache.set(levelId, level.mapData);
        return level.mapData;
    }
    if (!level.loadMapData) {
        throw new Error(`Level ${levelId} has neither mapData nor loadMapData.`);
    }

    const mapData = await level.loadMapData();
    loadedMapCache.set(levelId, mapData);
    return mapData;
}

/**
 * Looks up a level definition by numeric ID.
 */
export function getLevelDefinition(levelId: number): LevelDefinition {
    const level = LEVELS.find((entry) => entry.id === levelId);
    if (!level) {
        throw new Error(`Level ${levelId} is not defined in LEVELS.`);
    }
    return level;
}

/**
 * Reads the active level ID from the `?level=` URL query parameter,
 * falling back to the first level if missing or invalid.
 */
export function getLevelIdFromUrl(): number {
    if (typeof window === 'undefined') {
        return LEVELS[0].id;
    }

    const raw = new URLSearchParams(window.location.search).get('level');
    if (raw !== null && raw.trim() !== '') {
        const parsed = Number(raw);
        if (
            Number.isInteger(parsed) &&
            LEVELS.some((entry) => entry.id === parsed)
        ) {
            return parsed;
        }
    }

    return LEVELS[0].id;
}

export type AppPage = 'menu' | 'game' | 'levels' | 'instructions';

/**
 * Determines the initial page from the URL:
 * - `?level=<valid>` opens directly into that level (`'game'`).
 * - Otherwise opens the main menu (`'menu'`).
 */
export function getPageFromUrl(): AppPage {
    if (typeof window === 'undefined') {
        return 'game';
    }

    const rawLevel = new URLSearchParams(window.location.search).get('level');
    if (rawLevel !== null && rawLevel.trim() !== '') {
        const parsed = Number(rawLevel);
        if (
            Number.isInteger(parsed) &&
            LEVELS.some((entry) => entry.id === parsed)
        ) {
            return 'game';
        }
    }

    return 'menu';
}

/**
 * Keeps the address bar clean:
 * - In-game (`'game'`): `?level=<levelId>`
 * - Menu / other screens: `/` (no query params)
 */
export function setLevelIdInUrl(
    levelId: number,
    replace: boolean = false,
    page: AppPage = 'game',
): void {
    if (typeof window === 'undefined') {
        return;
    }

    const url = new URL(window.location.href);
    const nextLevel = page === 'game' ? String(levelId) : null;
    const alreadyMatches =
        url.searchParams.get('level') === nextLevel &&
        !url.searchParams.has('page');

    url.searchParams.delete('page');
    if (nextLevel !== null) {
        url.searchParams.set('level', nextLevel);
    } else {
        url.searchParams.delete('level');
    }

    if (replace || alreadyMatches) {
        window.history.replaceState({ levelId, page }, '', url.toString());
    } else {
        window.history.pushState({ levelId, page }, '', url.toString());
    }
}
