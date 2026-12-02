interface InstructionsProps {
    onBack: () => void;
}

export function Instructions({ onBack }: InstructionsProps) {
    return (
        <main className="instructions-page">
            <div className="instructions-header">
                <button
                    className="button btn-secondary"
                    onClick={onBack}
                >
                    ← Back
                </button>
            </div>

                <div className="instructions-content">
                    <h1 className="instructions-title">Instructions</h1>

                        <div className="instructions-panels">
                            <section className="instructions-panel">
                                <h2>How it works</h2>
                                <ul className="instructions-list">
                                    <li>
                                        Write JavaScript to guide the robot to the
                                        teleporter goal.
                                    </li>
                                    <li>
                                        <code>start()</code> runs once when you press
                                        Run. <code>update()</code> loops every 100ms
                                        after.
                                    </li>
                                    <li>
                                        Optional <code>signal()</code> runs when you
                                        press <strong>Spacebar</strong> (jolts the robot
                                        for 0.5s, 0.1s cooldown).
                                    </li>
                                    <li>
                                        Hover the level to see <code>(x, y)</code>{' '}
                                        coordinates (1 tile = 10) and tile types. Click{' '}
                                        <code>?</code> in the editor for level tips.
                                    </li>
                                </ul>
                                <p className="instructions-note">
                                    Your code and best times are saved automatically per
                                    level in your browser.
                                </p>
                            </section>

                                        <section className="instructions-panel">
                                            <h2>Movement &amp; Utilities</h2>
                                            <dl className="instructions-cmd-list">
                                                <div className="instructions-cmd-row">
                                                    <dt>
                                                        <code>moveRight()</code>{' '}
                                                        <code>moveLeft()</code>{' '}
                                                        <code>stop()</code>
                                                    </dt>
                                                    <dd>Start or stop horizontal movement.</dd>
                                                </div>
                                                <div className="instructions-cmd-row">
                                                    <dt>
                                                        <code>jump()</code>
                                                    </dt>
                                                    <dd>
                                                        Jump upward when standing on ground, a ramp,
                                                        or a platform.
                                                    </dd>
                                                </div>
                                                <div className="instructions-cmd-row">
                                                    <dt>
                                                        <code>sleep(ms)</code>
                                                    </dt>
                                                    <dd>
                                                        Pause execution (<code>1000</code> = 1
                                                        second). No <code>async/await</code> needed.
                                                    </dd>
                                                </div>
                                                <div className="instructions-cmd-row">
                                                    <dt>
                                                        <code>track(variable)</code>
                                                    </dt>
                                                    <dd>
                                                        Display a live variable in the top-right
                                                        HUD.
                                                    </dd>
                                                </div>
                                            </dl>
                                        </section>

                                        <section className="instructions-panel instructions-panel-wide">
                                            <h2>Sensors &amp; State</h2>
                                            <dl className="instructions-cmd-list instructions-cmd-grid">
                                                <div className="instructions-cmd-row">
                                                    <dt>
                                                        <code>detect(angle, type, maxDistance)</code>
                                                    </dt>
                                                    <dd>
                                                        Casts a ray (<code>0</code> right,{' '}
                                                        <code>90</code> up, <code>180</code> left,{' '}
                                    <code>270</code> down). Hover any tile or
                                    object in-game to see its type (
                                    <code>&apos;ground&apos;</code>,{' '}
                                    <code>&apos;platform&apos;</code>,{' '}
                                    <code>&apos;glass&apos;</code>,{' '}
                                    <code>&apos;jump-pad&apos;</code>,{' '}
                                    <code>&apos;danger&apos;</code>,{' '}
                                    <code>&apos;key&apos;</code>,{' '}
                                    <code>&apos;door&apos;</code>,{' '}
                                    <code>&apos;goal&apos;</code>, or{' '}
                                    <code>&apos;any&apos;</code>).
                                </dd>
                        </div>
                        <div className="instructions-cmd-row">
                            <dt>
                                <code>isTouching(type)</code>
                            </dt>
                            <dd>
                                Checks direct contact: <code>&apos;ground&apos;</code>{' '}
                                (under feet), <code>&apos;wall&apos;</code> /{' '}
                                <code>&apos;left&apos;</code> /{' '}
                                <code>&apos;right&apos;</code> (solid tile,
                                closed door, or level edge on the side),{' '}
                                <code>&apos;ceiling&apos;</code>,{' '}
                                <code>&apos;platform&apos;</code>,{' '}
                                <code>&apos;glass&apos;</code>, or{' '}
                                <code>&apos;any&apos;</code>.
                            </dd>
                        </div>
                        <div className="instructions-cmd-row">
                            <dt>
                                <code>hasKey()</code>
                            </dt>
                            <dd>
                                Returns <code>true</code> while the robot is
                                holding a keycard.
                            </dd>
                        </div>
                        <div className="instructions-cmd-row">
                            <dt>
                                <code>getPosition()</code> /{' '}
                                <code>getSpeed()</code>
                            </dt>
                            <dd>
                                Returns <code>{'{ x, y }'}</code> position
                                (1 tile = 10) or velocity (+x right, +y up).
                            </dd>
                        </div>
                    </dl>
                </section>
            </div>
        </div>
        </main >
    );
}
