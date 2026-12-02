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
                            <h2>How to play</h2>
                            <ul>
                                <li>
                                    Guide the robot from spawn to the teleporter
                                    goal by writing JavaScript.
                                </li>
                                <li>
                                    Put one-time setup or opening sequences into{' '}
                                    <code>start()</code>. It runs once when you
                                    press Run.
                                </li>
                                <li>
                                    Put repeating logic into <code>update()</code>.
                                    It runs every 100ms after <code>start()</code>{' '}
                                    finishes.
                                </li>
                                <li>
                                    Optionally add <code>signal()</code> and press{' '}
                                    <strong>Spacebar</strong> while running to
                                    interrupt other code, stun the robot for 0.5s,
                                    and run <code>signal()</code> on demand (0.1s
                                    cooldown).
                                </li>
                                <li>
                                    Use <code>sleep(ms)</code> to pause your script
                                    without writing <code>async/await</code>.
                                </li>
                                <li>
                                    Use <code>track(myVar)</code> to watch live
                                    variable values in the top-right HUD.
                                </li>
                                <li>
                                    Hover over the level to inspect{' '}
                                    <code>(x, y)</code> coordinates in game units (
                                    <strong>1 tile = 10 units</strong>).
                                </li>
                            </ul>
                            <p className="instructions-note">
                                Your code and best completion time are saved
                                automatically for each level in your browser.
                            </p>
                        </section>

                        <section className="instructions-panel">
                            <h2>Robot commands</h2>
                            <ul>
                                <li>
                                    <code>moveRight()</code> /{' '}
                                    <code>moveLeft()</code> / <code>stop()</code> —
                                    control horizontal movement.
                                </li>
                                <li>
                                    <code>jump()</code> — jump upward when standing
                                    on ground, a ramp, or a platform.
                                </li>
                                <li>
                                    <code>detect(angle, type, maxDistance)</code> —
                                    casts a sensor ray (<code>0</code> right,{' '}
                                    <code>90</code> up, <code>180</code> left,{' '}
                                    <code>270</code> down) for <code>&apos;any&apos;</code>,{' '}
                                    <code>&apos;ground&apos;</code>, <code>&apos;platform&apos;</code>,{' '}
                                    <code>&apos;glass&apos;</code>, <code>&apos;jump-pad&apos;</code>,{' '}
                                    <code>&apos;danger&apos;</code>, <code>&apos;key&apos;</code>,{' '}
                                    <code>&apos;door&apos;</code>, or <code>&apos;goal&apos;</code>.
                                </li>
                                <li>
                                    <code>hasKey()</code> — returns{' '}
                                    <code>true</code> if the robot is holding a
                                    keycard.
                                </li>
                                <li>
                                    <code>getPosition()</code> — returns{' '}
                                    <code>{'{ x, y }'}</code> in game units (1 tile
                                    = 10).
                                </li>
                                <li>
                                    <code>getSpeed()</code> — returns{' '}
                                    <code>{'{ x, y }'}</code> velocity in units/sec
                                    (+x right, +y up).
                                </li>
                                <li>
                                    <code>isTouching(type)</code> — returns{' '}
                                    <code>true</code> when touching{' '}
                                    <code>&apos;ground&apos;</code>, <code>&apos;wall&apos;</code>,{' '}
                                    <code>&apos;left&apos;</code>, <code>&apos;right&apos;</code>,{' '}
                                    <code>&apos;ceiling&apos;</code>, <code>&apos;platform&apos;</code>,{' '}
                                    <code>&apos;glass&apos;</code>, or <code>&apos;any&apos;</code>.
                                </li>
                            </ul>
                        </section>
                    </div>
                </div>
        </main>
    );
}
