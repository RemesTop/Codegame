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
        summary: 'Learn the basic commands to move, jump, pause, and loop.',
        tips: [
            {
                command: 'moveRight() / moveLeft() / stop()',
                text: 'Move continuously left or right, or stop horizontal movement.',
            },
            {
                command: 'jump()',
                text: 'Jump upward when standing on solid ground, a ramp, or a platform.',
            },
            {
                command: 'sleep(ms)',
                text: 'Pause execution for a number of milliseconds (1000ms = 1 second). No async/await needed.',
            },
            {
                command: 'start() & update()',
                text: 'start() runs once when you press Run. After it finishes, update() runs repeatedly every 100ms.',
            },
            {
                command: 'track(myVar)',
                text: 'Display a live variable value in the top-right corner of the game view.',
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
        summary: 'Watch out for green danger tiles and use detect() to sense obstacles.',
        tips: [
            {
                command: 'Danger tiles',
                text: 'Green skull tiles reset your run on contact. Jump over them cleanly.',
            },
            {
                command: 'detect(angle, type, maxDistance)',
                text: 'Casts a ray from the robot. Angles: 0 = right, 90 = up, 180 = left, 270 = down (negative angles wrap clockwise).',
            },
            {
                command: 'Distances',
                text: 'Measured in game units where 1 tile = 10 units. Pass maxDistance to get true/false, or omit it to get the distance.',
            },
            {
                command: 'Types',
                text: "Start with 'ground', 'danger', 'goal', or 'any'.",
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
        summary: 'Collect a keycard to unlock the door, and use signal() for manual interrupts.',
        tips: [
            {
                command: 'Keycards & Doors',
                text: 'Touch a floating keycard to pick it up. Walking near a locked door automatically unlocks it.',
            },
            {
                command: 'hasKey()',
                text: 'Returns true while the robot is holding a keycard, so update() can change routes once collected.',
            },
            {
                command: 'signal()',
                text: 'Press Spacebar while running (outside the editor) to interrupt other code, stun the robot briefly (0.5s), and run signal() on demand (0.1s cooldown).',
            },
            {
                command: 'detect(..., "key" / "door")',
                text: "You can also sense uncollected keys ('key') and locked doors ('door') with detect().",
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
        summary: 'Use surface checks and sensors instead of brittle sleep() timings.',
        tips: [
            {
                command: 'isTouching(type)',
                text: "Checks contact with 'ground', 'wall', 'left', 'right', 'ceiling', or 'any'. Great for bouncing off walls or checking before jumping.",
            },
            {
                command: 'Multiple keys',
                text: 'Each keycard opens one locked door. Check hasKey() to know whether to hunt for the next key or head for a door.',
            },
            {
                command: 'Combine sensors',
                text: 'Pairing isTouching("wall") with detect() lets one short update() loop navigate long corridors.',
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
        summary: 'Jump up through metal scaffolds, and move fast on breakable glass.',
        tips: [
            {
                command: 'One-way platforms',
                text: 'You can jump up through metal platforms from below and pass through from the sides, then land cleanly on top.',
            },
            {
                command: 'Glass platforms',
                text: 'Light-blue glass platforms crack as soon as you land on them and shatter after 0.5s, or immediately when you jump off.',
            },
            {
                command: 'Platform detection',
                text: "detect() recognizes 'platform' (metal and intact glass) and 'glass' (intact glass only). Both also match 'ground', and shattered glass lets rays pass through.",
            },
            {
                command: 'isTouching("platform" / "glass")',
                text: 'Check whether the robot is currently standing on a platform or fragile glass.',
            },
        ],
        example: `function update() {
    if (isTouching('glass')) {
        // Jump right away before it shatters under you
        jump();
    }
}`,
    },
    6: {
        title: 'Coordinates & State Machines',
        summary: 'Use getPosition() and getSpeed() to navigate tall vertical levels.',
        tips: [
            {
                command: 'getPosition()',
                text: 'Returns { x, y } in game units (1 tile = 10 units), matching the hover coordinates in the bottom bar (x = 0 left, y = 0 bottom).',
            },
            {
                command: 'getSpeed()',
                text: 'Returns { x, y } velocity in units/sec (+x right, +y moving up, -y falling down).',
            },
            {
                command: 'Hover to measure',
                text: 'Move your mouse over any ledge in the game view to read its exact (x, y) coordinates for your if-conditions.',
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
        summary: 'Use mechanical spring pads to launch 5 tiles straight up.',
        tips: [
            {
                command: 'Jump pads',
                text: 'Walking or falling onto a green mechanical jump pad automatically launches you 5 tiles upward. No jump() call needed.',
            },
            {
                command: 'Air control',
                text: 'Call moveLeft(), moveRight(), or stop() while rising or falling to steer onto high ledges and platforms.',
            },
            {
                command: 'detect(..., "jump-pad")',
                text: "Use 'jump-pad' in detect() to spot spring pads ahead or below you.",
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
        title: 'Combining Jump Pads, Glass & signal()',
        summary: 'Chain spring launches, breakable glass hops, and quick signal() pivots.',
        tips: [
            {
                command: 'Mid-air pivots',
                text: 'Use getPosition() or a Spacebar signal() trigger to flip direction cleanly after a jump pad launch.',
            },
            {
                command: 'One-shot glass',
                text: 'Remember shattered glass stays broken for the rest of the run, so plan your return route if you need to backtrack.',
            },
            {
                command: 'Track state',
                text: 'Use track(state) to see which phase your state machine is currently in while debugging.',
            },
        ],
    },
    9: {
        title: 'Multi-Stage Routing',
        summary: 'Coordinate multiple keys, doors, platforms, and jump pads.',
        tips: [
            {
                command: 'Phase variable',
                text: 'Keep a let stage = 0; variable outside update() and advance it when you pick up a key or cross key (x, y) coordinates.',
            },
            {
                command: 'Avoid getting stuck',
                text: 'Check isTouching("wall") or Math.abs(getSpeed().x) < 5 to detect corners and change direction automatically.',
            },
            {
                command: 'Fast restarts',
                text: 'Iterate quickly with Stop/Run and inspect coordinates by hovering the map while stopped.',
            },
        ],
    },
    10: {
        title: 'Final Challenge',
        summary: 'Bring every movement, sensor, and timing tool together.',
        tips: [
            {
                command: 'Plan the route',
                text: 'Scroll or drag across the paused level view to map out the keycard, door, glass platforms, and danger tiles first.',
            },
            {
                command: 'Hybrid control',
                text: 'Combine an automated update() loop (using detect(), getPosition(), and isTouching()) with Spacebar signal() overrides for tricky jumps.',
            },
            {
                command: 'Beat your best time',
                text: 'Once your script finishes cleanly, tighten sleep() pauses and switch to reactive checks to shave off seconds.',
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
                            const currentTag =
                                lvl.id === currentLevelId ? ' (Current)' : '';
                            return (
                                <option key={lvl.id} value={lvl.id}>
                                    {lvl.name}
                                    {suffix}
                                    {currentTag}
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
