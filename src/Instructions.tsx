import { InstructionSlides } from './InstructionSlides';
import { AngleCompass, LookVsFeel } from './InstructionVisuals';

interface InstructionsProps {
    onBack: () => void;
}

/**
 * Main menu Instructions page:
 * - Interactive 4-slide walkthrough with real in-game sprite scenes and Prev/Next arrows.
 * - Expandable Full command reference below.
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
                <h1 className="instructions-title">Instructions</h1>

                <InstructionSlides />

                <details className="instructions-reference">
                    <summary>Full command reference</summary>

                    <div className="reference-grid">
                        <section className="reference-group">
                            <h3>Move</h3>
                            <dl>
                                <dt>
                                    <code>moveRight()</code>{' '}
                                    <code>moveLeft()</code>{' '}
                                    <code>stop()</code>
                                </dt>
                                <dd>Starts walking (it keeps going) or stops.</dd>
                                <dt>
                                    <code>jump()</code>
                                </dt>
                                <dd>Jumps, if its feet are on something.</dd>
                            </dl>
                        </section>

                        <section className="reference-group">
                            <h3>Wait &amp; watch</h3>
                            <dl>
                                <dt>
                                    <code>sleep(ms)</code>
                                </dt>
                                <dd>Pauses the script. 1000 is one second.</dd>
                                <dt>
                                    <code>track(variable)</code>
                                </dt>
                                <dd>Shows a variable live in the top-right corner.</dd>
                            </dl>
                        </section>

                        <section className="reference-group">
                            <h3>Know</h3>
                            <dl>
                                <dt>
                                    <code>hasKey()</code>
                                </dt>
                                <dd>Is it holding a keycard?</dd>
                                <dt>
                                    <code>getPosition()</code>
                                </dt>
                                <dd>
                                    <code>{'{ x, y }'}</code>, same numbers as the hover
                                    coordinates. 1 tile = 10.
                                </dd>
                                <dt>
                                    <code>getSpeed()</code>
                                </dt>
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
                                            <th>
                                                <code>detect()</code>
                                            </th>
                                            <th>
                                                <code>isTouching()</code>
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        <tr>
                                            <td>
                                                <code>&apos;wall&apos;</code>
                                            </td>
                                            <td>Blocks the robot</td>
                                            <td>Left or right side</td>
                                        </tr>
                                        <tr>
                                            <td>
                                                <code>&apos;ground&apos;</code>
                                            </td>
                                            <td>Anything solid, platforms too</td>
                                            <td>Under its feet</td>
                                        </tr>
                                        <tr>
                                            <td>
                                                <code>&apos;platform&apos;</code>
                                            </td>
                                            <td>Metal or glass</td>
                                            <td>Standing on one</td>
                                        </tr>
                                        <tr>
                                            <td>
                                                <code>&apos;glass&apos;</code>
                                            </td>
                                            <td>Unbroken glass</td>
                                            <td>Standing on it</td>
                                        </tr>
                                        <tr>
                                            <td>
                                                <code>&apos;danger&apos;</code>{' '}
                                                <code>&apos;jump-pad&apos;</code>
                                            </td>
                                            <td>Yes</td>
                                            <td>No</td>
                                        </tr>
                                        <tr>
                                            <td>
                                                <code>&apos;key&apos;</code>{' '}
                                                <code>&apos;door&apos;</code>{' '}
                                                <code>&apos;goal&apos;</code>
                                            </td>
                                            <td>Yes</td>
                                            <td>No</td>
                                        </tr>
                                        <tr>
                                            <td>
                                                <code>&apos;left&apos;</code>{' '}
                                                <code>&apos;right&apos;</code>{' '}
                                                <code>&apos;ceiling&apos;</code>
                                            </td>
                                            <td>No</td>
                                            <td>Yes</td>
                                        </tr>
                                        <tr>
                                            <td>
                                                <code>&apos;any&apos;</code>
                                            </td>
                                            <td>First thing hit</td>
                                            <td>Any contact</td>
                                        </tr>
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
        </main>
    );
}
