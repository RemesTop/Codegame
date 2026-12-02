import { LEVELS } from './game/Levels/levels';
import {
    AngleCompass,
    CodeExample,
    LifecycleTimeline,
    LookVsFeel,
} from './InstructionVisuals';

/**
 * One new thing a level introduces.
 * - `code` is something the player can actually type (shown as a code chip).
 * - `label` is a plain-language name for a mechanic, like "Glass platforms".
 * Use one or the other so players can tell what is typeable at a glance.
 */
export interface NewThing {
    code?: string;
    label?: string;
    text: string;
}

/** Optional diagram shown under "New here". */
type LevelVisual = 'lifecycle' | 'lifecycle-signal' | 'compass' | 'look-vs-feel';

export interface LevelInstructionEntry {
    title: string;
    /** One quiet line of atmosphere. Keep it subtle. */
    flavor: string;
    /** The few things this level introduces. Aim for 1 to 3. */
    newThings: NewThing[];
    visual?: LevelVisual;
    /** Shown collapsed, so players can try first. */
    example?: string;
    /** Revealed one at a time, so players only see as much help as they ask for. */
    hints: string[];
    /** Earlier tools that are worth remembering here. */
    stillUseful?: string[];
}

export const LEVEL_INSTRUCTIONS: Record<number, LevelInstructionEntry> = {
    1: {
        title: 'First Steps',
        flavor: 'It already knows how to walk. It just needs to be told when.',
        newThings: [
            {
                code: 'moveRight()  moveLeft()  stop()',
                text: 'Once it starts walking, it keeps walking until you tell it otherwise.',
            },
            {
                code: 'jump()',
                text: 'Jumps, as long as its feet are on something.',
            },
            {
                code: 'start()  sleep(ms)',
                text: 'start() runs once when you press Run, top to bottom. sleep(1000) waits one second before the next line.',
            },
        ],
        visual: 'lifecycle',
        example: `function start() {
    moveRight();
    sleep(1000);    // walk for one second
    jump();
    sleep(500);
    stop();
}`,
        hints: [
            'Run it once and watch where it goes wrong. Then change one sleep() at a time.',
            'A shorter sleep() means an earlier jump. Changes of 100 or 200 are usually enough.',
        ],
    },
    2: {
        title: 'Looking Ahead',
        flavor: 'Timing everything by hand works. Until it does not.',
        newThings: [
            {
                code: 'update()',
                text: 'Instead of one fixed plan, check the level every 0.1 seconds and react to what is there.',
            },
            {
                code: 'detect(angle, type, distance)',
                text: "Looks in one direction. detect(0, 'wall', 20) asks: is there a wall within 2 tiles to the right?",
            },
            {
                label: 'Green skull tiles',
                text: 'One touch and the level resets.',
            },
        ],
        visual: 'compass',
        example: `function update() {
    moveRight();

    if (detect(0, 'wall', 15)) {
        jump();     // wall just ahead
    }
    if (detect(-30, 'danger', 20)) {
        jump();     // skulls ahead, slightly below
    }
}`,
        hints: [
            'Hover any tile to see its name in the bottom bar. That name is the word detect() wants.',
            'Jumping too late? Raise the distance. Too early? Lower it.',
            'Pointing slightly downward (like -30) catches things on the floor ahead.',
        ],
    },
    3: {
        title: 'Keycards & the Override',
        flavor: 'Spacebar works. It just does not feel good. For one of you.',
        newThings: [
            {
                label: 'Keycards & doors',
                text: 'Walk into a keycard to pick it up. A locked door opens when the robot gets close while carrying one.',
            },
            {
                code: 'hasKey()',
                text: 'True while it is carrying a keycard. Handy for turning back once it has one.',
            },
            {
                code: 'signal()',
                text: 'Runs when you press Space. It interrupts whatever was running and jolts the robot for half a second first. It works every time.',
            },
        ],
        visual: 'lifecycle-signal',
        example: `let goingRight = true;

function update() {
    if (goingRight) {
        moveRight();
    } else {
        moveLeft();
    }
}

function signal() {
    goingRight = !goingRight;   // Space: turn around
}`,
        hints: [
            'You can solve this without signal(). hasKey() tells you when to turn around.',
            "detect() can also look for 'key' and 'door'.",
        ],
        stillUseful: ['detect()', 'update()'],
    },
    4: {
        title: 'Look vs Feel',
        flavor: 'Walk until something stops you. Turn around. Repeat.',
        newThings: [
            {
                code: 'isTouching(type)',
                text: "Feels instead of looks. isTouching('wall') is true while the robot is pressed against one. 'left', 'right', 'ground' and 'ceiling' work too.",
            },
            {
                label: 'More than one door',
                text: 'Each keycard opens one door.',
            },
        ],
        visual: 'look-vs-feel',
        example: `let goingRight = true;

function update() {
    if (goingRight) {
        moveRight();
    } else {
        moveLeft();
    }

    if (isTouching('right')) {
        goingRight = false;     // bumped into something on the right
    }
    if (isTouching('left')) {
        goingRight = true;      // bumped into something on the left
    }
}`,
        hints: [
            'Rule of thumb: detect() to plan ahead, isTouching() to react to what just happened.',
            "Checking isTouching('ground') before jump() avoids wasted jumps in mid-air.",
            'Use hasKey() to tell whether it still needs another keycard.',
        ],
        stillUseful: ['hasKey()', 'detect()'],
    },
    5: {
        title: 'Platforms',
        flavor: 'Some floors hold. Some only hold for a moment.',
        newThings: [
            {
                label: 'Metal platforms',
                text: 'The robot can jump up through them from below and land on top.',
            },
            {
                label: 'Glass platforms',
                text: 'Crack on landing and shatter half a second later, or right away if it jumps off. Broken glass stays broken until the level resets.',
            },
        ],
        example: `function update() {
    if (isTouching('glass')) {
        jump();     // do not stand around on glass
    }
}`,
        hints: [
            "'platform' means metal or glass, in both detect() and isTouching(). 'glass' means only glass.",
            "'wall' never matches platforms, since the robot can pass through them.",
        ],
        stillUseful: ['isTouching()', 'detect()'],
    },
    6: {
        title: 'Coordinates & Keeping Watch',
        flavor: 'It helps to know exactly where it is. Someone should.',
        newThings: [
            {
                code: 'getPosition()',
                text: '{ x, y } using the same numbers as the hover coordinates. x grows to the right, y grows upward, and 1 tile = 10.',
            },
            {
                code: 'getSpeed()',
                text: '{ x, y } speed. Positive y means rising, negative y means falling.',
            },
            {
                code: 'track(variable)',
                text: 'Shows a variable in the top-right corner while the script runs. Useful when the robot does something and you are not sure why.',
            },
        ],
        example: `let height = 0;
track(height);

function update() {
    height = getPosition().y;

    if (height < 50) {
        moveRight();    // still on the lower floor
    } else {
        moveLeft();     // made it up, head back
    }
}`,
        hints: [
            'Hover over a ledge to read its coordinates, then use those numbers in your if statements.',
            'getSpeed().y below 0 means it has started falling. A good moment to steer.',
        ],
        stillUseful: ['hasKey()', 'isTouching()'],
    },
    7: {
        title: 'Jump Pads',
        flavor: 'Up is just another direction to be sent in.',
        newThings: [
            {
                label: 'Green jump pads',
                text: 'Step on one and the robot is launched about 5 tiles straight up. No jump() needed.',
            },
            {
                label: 'Steering in the air',
                text: 'moveLeft(), moveRight() and stop() still work while it is airborne.',
            },
        ],
        example: `function update() {
    if (getPosition().y < 100) {
        moveRight();    // walk onto the pad
    } else {
        moveLeft();     // launched: steer onto the ledge
    }
}
// Swap 100 for the ledge height you hovered.`,
        hints: [
            "detect(-45, 'jump-pad', 20) spots a pad ahead and below.",
            'Steer near the top of the launch, when getSpeed().y gets close to 0.',
        ],
        stillUseful: ['getPosition()', 'getSpeed()'],
    },
    8: {
        title: 'One Step at a Time',
        flavor: 'Same moves as before. Just more of them, in a row.',
        newThings: [
            {
                label: 'Nothing new to learn',
                text: 'Combines jump pads, glass and turns. The new skill is splitting the route into steps.',
            },
            {
                code: 'let stage = 0;',
                text: 'A variable outside update() that remembers which step the robot is on.',
            },
        ],
        example: `let stage = 0;
track(stage);

function update() {
    if (stage === 0) {
        moveRight();
        if (isTouching('right')) {
            stage = 1;      // reached the wall
        }
    } else if (stage === 1) {
        moveLeft();
        if (getPosition().y > 150) {
            stage = 2;      // got launched up
        }
    } else {
        stop();
    }
}`,
        hints: [
            'Broken glass stays gone, so plan a route that never needs the same glass twice.',
            'signal() can push stage forward by hand, if you do not mind the jolt.',
        ],
        stillUseful: ['track()', 'getPosition()', 'isTouching()'],
    },
    9: {
        title: 'The Long Way Round',
        flavor: 'Bigger level. Same routine. Nobody said it would get more interesting.',
        newThings: [
            {
                label: 'Nothing new to learn',
                text: 'Same tools, longer route. Plan before you write.',
            },
        ],
        hints: [
            'Drag the view around before pressing Run and list every key, door and pad in order.',
            'Write one stage, run it, then add the next. Do not write the whole route at once.',
            "If it gets stuck against a wall, isTouching('wall') or a getSpeed().x near 0 will tell you.",
        ],
        stillUseful: ['let stage', 'track()', 'hasKey()'],
    },
    10: {
        title: 'Final Challenge',
        flavor: 'The last one. Probably.',
        newThings: [
            {
                label: 'Everything at once',
                text: 'Keycard, door, glass, pads and danger, all in one place.',
            },
        ],
        hints: [
            'Map the route first. Every obstacle here is one you have already handled.',
            'Clean sensor logic and Spacebar overrides both get it to the teleporter. Only one of you feels the difference.',
            'Once it makes it, try replacing sleep() calls with sensor checks for a better time.',
        ],
        stillUseful: ['let stage', 'detect()', 'getPosition()', 'signal()'],
    },
};

/** Draws the optional diagram for a level. */
function LevelVisualBlock({ visual }: { visual: LevelVisual }) {
    switch (visual) {
        case 'lifecycle':
            return <LifecycleTimeline showSignal={false} />;
        case 'lifecycle-signal':
            return <LifecycleTimeline showSignal={true} />;
        case 'compass':
            return <AngleCompass />;
        case 'look-vs-feel':
            return <LookVsFeel />;
    }
}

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
                    <label htmlFor="instructions-level-select">Topic:</label>
                    <select
                        id="instructions-level-select"
                        className="editor-instructions-select"
                        value={activeLevelId}
                        onChange={(e) => onSelectLevel(Number(e.target.value))}
                    >
                        {availableLevels.map((lvl) => {
                            const info = LEVEL_INSTRUCTIONS[lvl.id];
                            return (
                                <option key={lvl.id} value={lvl.id}>
                                    {info ? info.title : lvl.name}
                                </option>
                            );
                        })}
                    </select>
                </div>
            </div>

            <div className="editor-instructions-body">
                {/* key resets every collapsed hint/example when switching topics */}
                <article className="editor-instructions-card" key={activeLevelId}>
                    <div className="editor-instructions-card-heading">
                        <h3>{entry.title}</h3>
                    </div>
                    <p className="editor-instructions-flavor">{entry.flavor}</p>

                    <h4 className="editor-instructions-section-title">
                        New here
                    </h4>
                    <ul className="editor-instructions-new">
                        {entry.newThings.map((thing, idx) => (
                            <li key={idx}>
                                {thing.code ? (
                                    <code className="editor-instructions-cmd">
                                        {thing.code}
                                    </code>
                                ) : (
                                    <strong className="editor-instructions-label">
                                        {thing.label}
                                    </strong>
                                )}
                                <p>{thing.text}</p>
                            </li>
                        ))}
                    </ul>

                    {entry.visual && (
                        <div className="editor-instructions-visual">
                            <LevelVisualBlock visual={entry.visual} />
                        </div>
                    )}

                    {entry.example && (
                        <details className="editor-instructions-reveal">
                            <summary>Show an example</summary>
                            <CodeExample code={entry.example} />
                        </details>
                    )}

                    {entry.hints.length > 0 && (
                        <div className="editor-instructions-hints">
                            <h4 className="editor-instructions-section-title">
                                Stuck?
                            </h4>
                            {entry.hints.map((hint, idx) => (
                                <details
                                    key={idx}
                                    className="editor-instructions-reveal editor-instructions-hint"
                                >
                                    <summary>Hint {idx + 1}</summary>
                                    <p>{hint}</p>
                                </details>
                            ))}
                        </div>
                    )}

                    {entry.stillUseful && entry.stillUseful.length > 0 && (
                        <p className="editor-instructions-still">
                            <span>Still useful:</span>
                            {entry.stillUseful.map((item) => (
                                <code key={item} className="editor-instructions-cmd">
                                    {item}
                                </code>
                            ))}
                        </p>
                    )}
                </article>
            </div>
        </div>
    );
}
