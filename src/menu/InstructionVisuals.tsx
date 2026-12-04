/**
 * Small visual building blocks shared by the main menu Instructions page
 * (`Instructions.tsx`) and the in-editor per-level panel (`LevelInstructions.tsx`).
 *
 * Keeping them here means both places draw the same timeline, compass and
 * code blocks, so a player who learned something on one screen recognises it
 * on the other.
 */

interface CodeExampleProps {
    code: string;
    label?: string;
}

/**
 * Renders a read-only code sample with `// comments` dimmed so the actual
 * commands stand out. This is a deliberately tiny "highlighter": it splits each
 * line at the first `//`. Our examples never put `//` inside a string, so that
 * is safe enough here (do not reuse it for player code).
 */
export function CodeExample({ code, label }: CodeExampleProps) {
    const lines = code.split('\n');

    return (
        <div className="code-example">
            {label && <span className="code-example-label">{label}</span>}
            <pre>
                <code>
                    {lines.map((line, idx) => {
                        const commentStart = line.indexOf('//');
                        const isLast = idx === lines.length - 1;
                        if (commentStart === -1) {
                            return (
                                <span key={idx}>
                                    {line}
                                    {!isLast && '\n'}
                                </span>
                            );
                        }
                        return (
                            <span key={idx}>
                                {line.slice(0, commentStart)}
                                <span className="code-comment">
                                    {line.slice(commentStart)}
                                </span>
                                {!isLast && '\n'}
                            </span>
                        );
                    })}
                </code>
            </pre>
        </div>
    );
}

interface LifecycleTimelineProps {
    /** Show the Spacebar / signal() branch underneath the main timeline. */
    showSignal?: boolean;
}

/**
 * Horizontal "what runs when" strip:
 *   Run -> start() once -> update() update() update() ... every 0.1s
 * with an optional Spacebar -> signal() interrupt row below it.
 */
export function LifecycleTimeline({ showSignal = true }: LifecycleTimelineProps) {
    return (
        <div className="lifecycle" aria-label="How your script runs over time">
            <div className="lifecycle-row">
                <span className="lifecycle-step lifecycle-run">Run</span>
                <span className="lifecycle-arrow" aria-hidden="true">→</span>
                <span className="lifecycle-step lifecycle-start">
                    start()
                    <small>once</small>
                </span>
                <span className="lifecycle-arrow" aria-hidden="true">→</span>
                <span className="lifecycle-ticks">
                    <span className="lifecycle-step lifecycle-update">update()</span>
                    <span className="lifecycle-step lifecycle-update">update()</span>
                    <span className="lifecycle-step lifecycle-update">update()</span>
                    <span className="lifecycle-dots" aria-hidden="true">…</span>
                </span>
            </div>
            <p className="lifecycle-caption">
                <code>update()</code> waits for <code>start()</code> to finish, then
                repeats every 0.1 seconds until you press Stop. Variables written
                outside both functions keep their values between ticks.
            </p>

            {showSignal && (
                <div className="lifecycle-signal">
                    <span className="lifecycle-key">Space</span>
                    <span className="lifecycle-arrow" aria-hidden="true">→</span>
                    <span className="lifecycle-step lifecycle-signal-step">signal()</span>
                    <span className="lifecycle-signal-text">
                        cuts in whenever you press it. The robot flinches for half a
                        second first. Then <code>update()</code> carries on.
                    </span>
                </div>
            )}
        </div>
    );
}

/**
 * Small compass showing the angle convention used by detect():
 * 0 = right, 90 = up, 180 = left, 270 = down, with a diagonal example.
 */
export function AngleCompass() {
    return (
        <figure className="angle-compass">
            <svg
                viewBox="0 0 160 160"
                width="150"
                height="150"
                role="img"
                aria-label="Angles: 0 is right, 90 is up, 180 is left, 270 is down, -45 is down and to the right"
            >
                <circle cx="80" cy="80" r="52" className="compass-ring" />
                <line x1="80" y1="80" x2="128" y2="80" className="compass-ray" />
                <line x1="80" y1="80" x2="80" y2="32" className="compass-ray" />
                <line x1="80" y1="80" x2="32" y2="80" className="compass-ray" />
                <line x1="80" y1="80" x2="80" y2="128" className="compass-ray" />
                <line x1="80" y1="80" x2="114" y2="114" className="compass-ray compass-ray-diag" />
                <circle cx="80" cy="80" r="7" className="compass-robot" />
                <text x="140" y="84" className="compass-label" textAnchor="start">0</text>
                <text x="80" y="22" className="compass-label" textAnchor="middle">90</text>
                <text x="20" y="84" className="compass-label" textAnchor="end">180</text>
                <text x="80" y="146" className="compass-label" textAnchor="middle">270</text>
                <text x="120" y="130" className="compass-label compass-label-diag" textAnchor="start">-45</text>
            </svg>
            <figcaption>Angles are measured from the robot. 0 is straight ahead to the right.</figcaption>
        </figure>
    );
}

/**
 * Side-by-side comparison of the two sensors, introduced in Level 4 and
 * repeated in the menu reference.
 */
export function LookVsFeel() {
    return (
        <div className="look-feel">
            <div className="look-feel-col">
                <h4>Look: <code>detect()</code></h4>
                <p>Something is over there, in a direction, within a distance.</p>
                <p className="look-feel-example"><code>detect(0, 'wall', 20)</code> wall within 2 tiles ahead?</p>
            </div>
            <div className="look-feel-col">
                <h4>Feel: <code>isTouching()</code></h4>
                <p>Something is pressed against the robot right now.</p>
                <p className="look-feel-example"><code>isTouching('wall')</code> already bumped into one?</p>
            </div>
        </div>
    );
}
