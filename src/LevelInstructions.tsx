import { LEVELS } from './game/Levels/levels';

export interface LevelInstructionTip {
    command?: string;
    text: string;
}

export interface LevelInstructionEntry {
    title: string;
    summary: string;
    tips: LevelInstructionTip[];
    example?: string;
}

export const LEVEL_INSTRUCTIONS: Record<number, LevelInstructionEntry> = {
    1: {
        title: 'Standard Movement',
        summary: 'Get the robot moving and see how start() and update() work.',
        tips: [
            {
                command: 'moveRight() / moveLeft() / stop()',
                text: 'Once you tell the robot to move, it keeps going until you tell it to stop or turn around.',
            },
            {
                command: 'jump()',
                text: 'Makes the robot jump if its feet are on the ground.',
            },
            {
                command: 'sleep(ms)',
                text: 'Pauses the script for a bit (1000 is one second). No need to mess with async or await.',
            },
            {
                command: 'start() & update()',
                text: 'start() runs once when you hit Run. After it finishes, update() keeps running every 100ms.',
            },
            {
                command: 'track(myVar)',
                text: 'Shows any variable in the top-right corner so you can see what the script is doing.',
            },
        ],
        example: `function start() {
    moveRight();
    sleep(1000);
    jump();
}

function update() {
    // Runs every 100ms after start() finishes
}`,
    },
    2: {
        title: 'Hazards & Sensors',
        summary: 'Watch out for the green skull tiles and let the robot look ahead.',
        tips: [
            {
                command: 'Danger tiles',
                text: 'Touching a green skull tile ends the attempt and resets the room, so get it over them cleanly.',
            },
            {
                command: 'detect(angle, type, maxDistance)',
                text: 'Shoots a sensor ray from the robot. 0 is right, 90 is up, 180 is left, and 270 is down (negative angles work too).',
            },
            {
                command: 'Distances',
                text: 'Every tile is 10 units wide. Give detect() a maxDistance to get true or false, or leave it out to get the exact distance.',
            },
            {
                command: 'Types',
                text: "Hover over any tile or object in the game view to see its exact detect() type next to the coordinates (like 'ground', 'danger', or 'goal').",
            },
        ],
        example: `function update() {
    moveRight();
    if (detect(0, 'ground', 15) || detect(-30, 'danger', 20)) {
        jump();
    }
}`,
    },
    3: {
        title: 'Keycards, Doors & signal()',
        summary: 'Get the robot to the keycard and door, or try triggering code with Spacebar.',
        tips: [
            {
                command: 'Keycards & Doors',
                text: 'Walk the robot into a keycard to pick it up. Getting close to a locked door opens it automatically.',
            },
            {
                command: 'hasKey()',
                text: 'Tells you if the robot is holding a keycard, making it easy to change its path once it has one.',
            },
            {
                command: 'signal()',
                text: 'Press Spacebar while running to force an override. It jolts the robot for 0.5s before running signal(). The robot clearly does not like it, though you are free to ignore that.',
            },
            {
                command: 'detect(..., "key" / "door")',
                text: "You can also scan for 'key' and 'door' with detect().",
            },
        ],
        example: `let dir = 'right';

function update() {
    if (dir === 'right') moveRight();
    else moveLeft();
}

function signal() {
    dir = dir === 'right' ? 'left' : 'right';
}`,
    },
    4: {
        title: 'Reactive Loops & Multiple Doors',
        summary: 'Let the robot react to walls and ground instead of guessing every sleep() timer.',
        tips: [
            {
                command: 'isTouching(type)',
                text: "Checks direct contact: 'ground' (under feet), 'wall' / 'left' / 'right' (any solid tile, closed door, or level edge on the side), 'ceiling', or 'any'.",
            },
            {
                command: 'Multiple keys',
                text: 'Each keycard opens one door. Use hasKey() to check whether it still needs another key.',
            },
            {
                command: 'Keep update() simple',
                text: 'Mixing isTouching() with detect() lets a few lines guide the robot through most of the room on its own.',
            },
        ],
        example: `let goingRight = true;

function update() {
    if (goingRight) moveRight();
    else moveLeft();

    if (isTouching('right')) goingRight = false;
    if (isTouching('left')) goingRight = true;
    if (isTouching('ground') && detect(-45, 'danger', 20)) jump();
}`,
    },
    5: {
        title: 'One-Way & Glass Platforms',
        summary: 'Jump up through metal platforms, and do not leave the robot standing on glass.',
        tips: [
            {
                command: 'One-way platforms',
                text: 'The robot can jump straight up through metal platforms from underneath and land on top of them.',
            },
            {
                command: 'Glass platforms',
                text: 'The light-blue glass platforms crack as soon as the robot lands on them. They shatter after 0.5s, or right away if it jumps off.',
            },
            {
                command: 'Platform detection',
                text: "detect() can look for 'platform' (metal and intact glass) or 'glass' specifically. Once glass breaks, rays pass straight through it.",
            },
            {
                command: 'isTouching("platform" / "glass")',
                text: 'Useful if you want the robot to jump off glass the moment its feet touch down.',
            },
        ],
        example: `function update() {
    if (isTouching('glass')) {
        // Get off before it breaks
        jump();
    }
}`,
    },
    6: {
        title: 'Coordinates & State Machines',
        summary: 'Track the robot position and speed to get through tall vertical rooms.',
        tips: [
            {
                command: 'getPosition()',
                text: 'Gives you { x, y } in game units (1 tile = 10). These match the numbers shown in the bottom bar when you hover over the map.',
            },
            {
                command: 'getSpeed()',
                text: 'Gives you { x, y } speed (+x is right, +y is going up, -y is falling down).',
            },
            {
                command: 'Hover to measure',
                text: 'Hover your mouse over any ledge while stopped to grab its (x, y) coordinates for your if statements.',
            },
        ],
        example: `function update() {
    const pos = getPosition();
    const spd = getSpeed();

    if (!hasKey() && pos.y > 40) {
        moveRight();
    } else if (spd.y < 0 && pos.x > 120) {
        moveLeft();
    }
}`,
    },
    7: {
        title: 'Jump Pads',
        summary: 'Send the robot onto the green spring pads to launch it 5 tiles straight up.',
        tips: [
            {
                command: 'Jump pads',
                text: 'Walking or dropping onto a green jump pad flings the robot 5 tiles up automatically. No jump() call needed.',
            },
            {
                command: 'Mid-air steering',
                text: 'You can still call moveLeft(), moveRight(), or stop() while it is airborne to guide it onto high ledges.',
            },
            {
                command: 'detect(..., "jump-pad")',
                text: "Look for 'jump-pad' with detect() to line up the approach.",
            },
        ],
        example: `function update() {
    if (detect(0, 'jump-pad', 25)) {
        moveRight();
    }
    if (getSpeed().y > 0 && getPosition().y > 180) {
        moveLeft();
    }
}`,
    },
    8: {
        title: 'Jump Pads, Glass & signal()',
        summary: 'Chain spring launches, fragile glass hops, and quick direction changes.',
        tips: [
            {
                command: 'Quick pivots',
                text: 'Use getPosition() to flip direction cleanly after a launch, or hit Spacebar for signal() if you do not mind jolting it.',
            },
            {
                command: 'One-shot glass',
                text: 'Broken glass stays gone until the room resets, so plan ahead if the robot has to come back the same way.',
            },
            {
                command: 'Track state',
                text: 'Toss a track(state) at the top of the script so you can see where the logic is at while testing.',
            },
        ],
    },
    9: {
        title: 'Multi-Stage Routing',
        summary: 'Break bigger rooms down into simple steps.',
        tips: [
            {
                command: 'Use a step counter',
                text: 'A simple let stage = 0; outside update() makes it easy to split the route into small chunks.',
            },
            {
                command: 'Handle corners',
                text: 'Checking isTouching("wall") or low getSpeed().x helps catch when the robot bumps into a wall.',
            },
            {
                command: 'Scout the room first',
                text: 'Before hitting Run, scroll or drag the game view to see where every key, door, and jump pad is placed.',
            },
        ],
    },
    10: {
        title: 'Final Challenge',
        summary: 'One last room to get the robot through.',
        tips: [
            {
                command: 'Map out the path',
                text: 'Drag around the level while paused to check the keycard, door, glass platforms, and danger spots.',
            },
            {
                command: 'Clean code or brute force',
                text: 'You can guide it cleanly with update(), detect(), and getPosition(), or keep signal() ready on Spacebar to force tight turns whenever you want.',
            },
            {
                command: 'Go for a fast time',
                text: 'Once it makes it to the teleporter, try trimming extra sleeps or switching to sensor checks to beat your best time.',
            },
        ],
    },
};

interface LevelInstructionsProps {
    currentLevelId: number;
    selectedLevelId: number;
    onSelectLevel: (levelId: number) => void;
    onClose: () => void;
}

export function LevelInstructions({
    currentLevelId,
    selectedLevelId,
    onSelectLevel,
    onClose,
}: LevelInstructionsProps) {
    const availableLevels = LEVELS.filter((lvl) => lvl.id <= currentLevelId);
    const activeLevelId = availableLevels.some((l) => l.id === selectedLevelId)
        ? selectedLevelId
        : currentLevelId;
    const entry =
        LEVEL_INSTRUCTIONS[activeLevelId] ?? LEVEL_INSTRUCTIONS[1];
    const activeLevelMeta = LEVELS.find((l) => l.id === activeLevelId);

    return (
        <div className="editor-instructions">
            <div className="editor-instructions-header">
                <div className="editor-instructions-title-row">
                    <h2>Instructions</h2>
                    <button
                        className="button btn-secondary editor-instructions-close"
                        onClick={onClose}
                    >
                        Back to Code
                    </button>
                </div>

                <div className="editor-instructions-selector">
                    <label htmlFor="instructions-level-select">Level:</label>
                    <select
                        id="instructions-level-select"
                        className="editor-instructions-select"
                        value={activeLevelId}
                        onChange={(e) => onSelectLevel(Number(e.target.value))}
                    >
                        {availableLevels.map((lvl) => {
                            const info = LEVEL_INSTRUCTIONS[lvl.id];
                            const suffix = info ? ` - ${info.title}` : '';
                            return (
                                <option key={lvl.id} value={lvl.id}>
                                    {lvl.name}
                                    {suffix}
                                </option>
                            );
                        })}
                    </select>
                </div>
            </div>

            <div className="editor-instructions-body">
                <div className="editor-instructions-card">
                    <div className="editor-instructions-card-heading">
                        <span className="editor-instructions-badge">
                            {activeLevelMeta?.name ?? `Level ${activeLevelId}`}
                        </span>
                        <h3>{entry.title}</h3>
                    </div>
                    <p className="editor-instructions-summary">
                        {entry.summary}
                    </p>

                    <ul className="editor-instructions-list">
                        {entry.tips.map((tip, idx) => (
                            <li key={idx}>
                                {tip.command && (
                                    <code className="editor-instructions-cmd">
                                        {tip.command}
                                    </code>
                                )}{' '}
                                <span>{tip.text}</span>
                            </li>
                        ))}
                    </ul>

                    {entry.example && (
                        <div className="editor-instructions-example">
                            <span className="editor-instructions-example-label">
                                Example
                            </span>
                            <pre>
                                <code>{entry.example}</code>
                            </pre>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
