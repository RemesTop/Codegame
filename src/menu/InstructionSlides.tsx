import { AUTO, Game } from 'phaser';
import { useEffect, useRef, useState } from 'react';
import {
    DEMO_HEIGHT,
    DEMO_WIDTH,
    DemoHoverInfo,
    InstructionDemoScene,
} from '../game/scenes/InstructionDemoScene';
import { CodeExample } from './InstructionVisuals';

interface SlideItem {
    title: string;
    description: React.ReactNode;
    code: string;
    showSpaceIndicator?: boolean;
    showHoverBar?: boolean;
}

const DEFAULT_HOVER_PREVIEW: DemoHoverInfo = {
    x: 35,
    y: 25,
    types: ['glass', 'platform', 'ground'],
};

const SLIDES: SlideItem[] = [
    {
        title: 'Start & move',
        description: (
            <>
                <code>start()</code> runs once when you press{' '}
                <strong>Run</strong>. The robot keeps walking until told to stop
                or turn around, and <code>sleep(ms)</code> waits before the next
                line.
            </>
        ),
        code: `function start() {
    moveRight();
    sleep(700);
    jump();
}`,
    },
    {
        title: 'Loop & look ahead',
        description: (
            <>
                After <code>start()</code>, <code>update()</code> repeats every{' '}
                <code>0.1s</code>. Use <code>detect()</code> to spot walls or
                hazards ahead so the robot reacts on its own.
            </>
        ),
        code: `function update() {
    moveRight();
    if (detect(-28, 'danger', 22)) {
        jump();
    }
}`,
    },
    {
        title: 'Keycards & Spacebar override',
        description: (
            <>
                Keycards unlock doors automatically on approach. Pressing{' '}
                <strong>Spacebar</strong> mid-run triggers <code>signal()</code>
                , jolting the robot for <code>0.5s</code> first.
            </>
        ),
        code: `let right = false;
function update() {
    if (right) moveRight(); else moveLeft();
}
function signal() {
    right = true;   // Spacebar
}`,
        showSpaceIndicator: true,
    },
    {
        title: 'Position & track()',
        description: (
            <>
                <code>getPosition()</code> gives the robot&apos;s{' '}
                <code>{'{ x, y }'}</code> coordinates (<code>1 tile = 10</code>
                ). Pass a variable to <code>track()</code> to watch it live in
                the top-right corner.
            </>
        ),
        code: `let y = 0;
track(y);

function update() {
    y = getPosition().y;
    if (y < 50) moveRight();
    else moveLeft();
}`,
    },
    {
        title: 'Hover coordinates & ? tips',
        description: (
            <>
                Hover over the game view to see{' '}
                <code>(x, y)</code> coordinates and tile types. Click{' '}
                <strong>?</strong> in the editor whenever new tiles appear.
            </>
        ),
        code: `function update() {
    moveRight();
    if (isTouching('glass')) {
        jump();
    }
}`,
        showHoverBar: true,
    },
];

export function InstructionSlides() {
    const [index, setIndex] = useState(0);
    const [signalPressed, setSignalPressed] = useState(false);
    const [hoverInfo, setHoverInfo] = useState<DemoHoverInfo | null>(null);

    const hostRef = useRef<HTMLDivElement | null>(null);
    const gameRef = useRef<Phaser.Game | null>(null);
    const sceneRef = useRef<InstructionDemoScene | null>(null);

    const total = SLIDES.length;
    const slide = SLIDES[index];

    const goPrev = () => setIndex((i) => (i - 1 + total) % total);
    const goNext = () => setIndex((i) => (i + 1) % total);

    // Mount a single Phaser demo canvas while the Instructions page is open
    useEffect(() => {
        const parent = hostRef.current;
        if (!parent || gameRef.current) return;

        const demoScene = new InstructionDemoScene(0, {
            onHoverChange: (info) => setHoverInfo(info),
            onSignalKeyState: (pressed) => setSignalPressed(pressed),
        });
        sceneRef.current = demoScene;

        const game = new Game({
            type: AUTO,
            width: DEMO_WIDTH,
            height: DEMO_HEIGHT,
            parent,
            backgroundColor: '#2ea9ef',
            roundPixels: true,
            render: {
                antialias: true,
                mipmapFilter: 'LINEAR_MIPMAP_LINEAR',
            },
            scene: [demoScene],
            physics: {
                default: 'arcade',
                arcade: {
                    tileBias: 32,
                    overlapBias: 16,
                    gravity: { x: 0, y: 1400 },
                },
            },
        });
        gameRef.current = game;

        return () => {
            sceneRef.current = null;
            game.destroy(true);
            gameRef.current = null;
        };
    }, []);

    // Switch the active demo scenario without recreating the Phaser canvas
    useEffect(() => {
        setSignalPressed(false);
        setHoverInfo(null);
        sceneRef.current?.setSlideIndex(index);
    }, [index]);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'ArrowLeft') {
                setIndex((i) => (i - 1 + total) % total);
            } else if (e.key === 'ArrowRight') {
                setIndex((i) => (i + 1) % total);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [total]);

    const activeHover = hoverInfo ?? DEFAULT_HOVER_PREVIEW;

    return (
        <section
            className="instructions-slideshow"
            aria-label="How to play walkthrough"
        >
            <div className="slideshow-body">
                <button
                    type="button"
                    className="slideshow-arrow"
                    onClick={goPrev}
                    aria-label="Previous slide"
                >
                    ‹
                </button>

                <div className="slideshow-card">
                    <div className="slideshow-visual">
                        <div className="slide-viewport">
                            <div className="slide-canvas-stage">
                                <div
                                    ref={hostRef}
                                    className="slide-phaser-host"
                                />
                                {slide.showSpaceIndicator && (
                                    <span
                                        className={`slide-space-pill ${signalPressed ? 'pressed' : ''
                                            }`}
                                        aria-hidden="true"
                                    >
                                        Space
                                    </span>
                                )}
                            </div>

                            {slide.showHoverBar && (
                                <div className="slide-mock-footer">
                                    <span className="game-footer-coords">
                                        ({activeHover.x}, {activeHover.y})
                                    </span>
                                    {activeHover.types.length > 0 && (
                                        <span className="game-footer-hover-types">
                                            {activeHover.types.map((t) => (
                                                <span
                                                    key={t}
                                                    className="game-footer-type-chip"
                                                >
                                                    {t}
                                                </span>
                                            ))}
                                        </span>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="slideshow-info" key={index}>
                        <div className="slideshow-step-header">
                            <span className="slideshow-counter">
                                {index + 1} / {total}
                            </span>
                            <h2>{slide.title}</h2>
                        </div>

                        <p className="slideshow-desc">{slide.description}</p>

                        <CodeExample code={slide.code} />
                    </div>
                </div>

                <button
                    type="button"
                    className="slideshow-arrow"
                    onClick={goNext}
                    aria-label="Next slide"
                >
                    ›
                </button>
            </div>

            <div className="slideshow-dots" role="tablist" aria-label="Slides">
                {SLIDES.map((s, i) => {
                    const isActive = i === index;
                    return (
                        <button
                            key={s.title}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            aria-label={`Slide ${i + 1}: ${s.title}`}
                            className={`slideshow-dot ${isActive ? 'active' : ''}`}
                            onClick={() => setIndex(i)}
                        >
                            <svg
                                viewBox="0 0 24 13"
                                className="slideshow-dot-hex"
                                aria-hidden="true"
                            >
                                <polygon points="5,1.2 19,1.2 22.8,6.5 19,11.8 5,11.8 1.2,6.5" />
                            </svg>
                        </button>
                    );
                })}
            </div>
        </section>
    );
}
