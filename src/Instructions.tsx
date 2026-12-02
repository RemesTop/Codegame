import {
    AngleCompass,
    CodeExample,
    LifecycleTimeline,
    LookVsFeel,
} from './InstructionVisuals';

interface InstructionsProps {
    onBack: () => void;
}

/** The single example on the menu page. Kept short on purpose. */
const FIRST_SCRIPT = `function start() {
    moveRight();  // once, when you press Run
}

function update() {
    if (detect(0, 'wall', 10)) {
        jump();  // wall one tile ahead? hop
    }
}`;

/**
 * Main menu Instructions page.
 *
 * Teaches only the 30-second mental model (look, write, run + the start/update
 * timeline). Everything else is in a collapsed reference for returning players,
 * because each level's in-editor `?` panel introduces new tools when they appear.
 */
export function Instructions({ onBack }: InstructionsProps) {
    return (
        <main className="instructions-page">
            <div className="instructions-header">
                <button className="button btn-secondary" onClick={onBack}>
                    ← Back
                </button>
            </div>

            <div className="instructions-content">
                <header className="instructions-intro">
                    <h1 className="instructions-title">Instructions</h1>
                    <p className="instructions-flavor">
                        There is a robot. There is a goal. The robot does exactly what
                        it is told. You do the telling.
                    </p>
                </header>

                <section className="instructions-section">
                    <h2>The 30-second version</h2>
                    <ol className="instructions-steps">
                        <li className="instructions-step">
                            <span className="instructions-step-num">1</span>
                            <h3>Look</h3>
                            <p>
                                Hover over the level. The bottom bar shows where things
                                are and what they are called.
                            </p>
                        </li>
                        <li className="instructions-step">
                            <span className="instructions-step-num">2</span>
                            <h3>Write</h3>
                            <p>
                                Give the robot a routine in plain JavaScript. Get it to
                                the teleporter.
                            </p>
                        </li>
                        <li className="instructions-step">
                            <span className="instructions-step-num">3</span>
                            <h3>Run</h3>
                            <p>
                                Watch what it does. Fix the routine. Run it again. That
                                is most of the job.
                            </p>
                        </li>
                    </ol>
                </section>

                <section className="instructions-section">
                    <h2>How a script runs</h2>
                    <div className="instructions-split">
                        <LifecycleTimeline />
                        <CodeExample code={FIRST_SCRIPT} label="A whole script" />
                    </div>
                </section>

                <p className="instructions-reassure">
                    You do not need to memorize anything. Press <kbd>?</kbd> in the
                    editor for tips on the new things as they show up.
                </p>

                <details className="instructions-reference">
                    <summary>Full command reference</summary>

                    <div className="reference-grid">
                        <section className="reference-group">
                            <h3>Move</h3>
                            <dl>
                                <dt><code>moveRight()</code> <code>moveLeft()</code> <code>stop()</code></dt>
                                <dd>Starts walking (it keeps going) or stops.</dd>
                                <dt><code>jump()</code></dt>
                                <dd>Jumps, if its feet are on something.</dd>
                            </dl>
                        </section>

                        <section className="reference-group">
                            <h3>Wait &amp; watch</h3>
                            <dl>
                                <dt><code>sleep(ms)</code></dt>
                                <dd>Pauses the script. 1000 is one second.</dd>
                                <dt><code>track(variable)</code></dt>
                                <dd>Shows a variable live in the top-right corner.</dd>
                            </dl>
                        </section>

                        <section className="reference-group">
                            <h3>Know</h3>
                            <dl>
                                <dt><code>hasKey()</code></dt>
                                <dd>Is it holding a keycard?</dd>
                                <dt><code>getPosition()</code></dt>
                                <dd>
                                    <code>{'{ x, y }'}</code>, same numbers as the hover
                                    coordinates. 1 tile = 10.
                                </dd>
                                <dt><code>getSpeed()</code></dt>
                                <dd>
                                    <code>{'{ x, y }'}</code>. Positive x is right, positive
                                    y is rising, negative y is falling.
                                </dd>
                            </dl>
                        </section>

                        <section className="reference-group reference-group-wide">
                            <h3>Sense</h3>
                            <LookVsFeel />
                            <div className="reference-sense-detail">
                                <AngleCompass />
                                <table className="reference-types">
                                    <thead>
                                        <tr>
                                            <th>Word</th>
                                            <th><code>detect()</code></th>
                                            <th><code>isTouching()</code></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <tr><td><code>'wall'</code></td><td>Blocks the robot</td><td>Left or right side</td></tr>
                                        <tr><td><code>'ground'</code></td><td>Anything solid, platforms too</td><td>Under its feet</td></tr>
                                        <tr><td><code>'platform'</code></td><td>Metal or glass</td><td>Standing on one</td></tr>
                                        <tr><td><code>'glass'</code></td><td>Unbroken glass</td><td>Standing on it</td></tr>
                                        <tr><td><code>'danger'</code> <code>'jump-pad'</code></td><td>Yes</td><td>No</td></tr>
                                        <tr><td><code>'key'</code> <code>'door'</code> <code>'goal'</code></td><td>Yes</td><td>No</td></tr>
                                        <tr><td><code>'left'</code> <code>'right'</code> <code>'ceiling'</code></td><td>No</td><td>Yes</td></tr>
                                        <tr><td><code>'any'</code></td><td>First thing hit</td><td>Any contact</td></tr>
                                    </tbody>
                                </table>
                            </div>
                            <p className="reference-note">
                                Distances use the hover scale: 1 tile = 10. With a
                                distance, <code>detect()</code> answers true or false.
                                Without one, it gives the distance or{' '}
                                <code>undefined</code>.
                            </p>
                        </section>
                    </div>
                </details>

                <p className="instructions-note">
                    Your code and best times are saved in this browser, per level.
                </p>
            </div>
        </main >
    );
}
