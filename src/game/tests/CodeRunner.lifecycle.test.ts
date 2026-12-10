import { beforeEach, expect, test, vi } from 'vitest';
import { EventBus } from '../EventBus';

vi.mock('phaser', () => ({
  Events: {
    EventEmitter: class {
      on = vi.fn();
      off = vi.fn();
      emit = vi.fn();
      once = vi.fn();
      removeAllListeners = vi.fn();
    },
  },
}));

import { CodeRunner } from '../CodeRunner';

type MockTimer = {
  remove: ReturnType<typeof vi.fn>;
  callback: (() => Promise<void>) | undefined;
};

let mockTimer: MockTimer;
let mockTimers: MockTimer[];
let sleepCallback: (() => void) | undefined;
let scene: any;
let api: {
  moveRight: ReturnType<typeof vi.fn>;
  moveLeft: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  jump: ReturnType<typeof vi.fn>;
  detect: ReturnType<typeof vi.fn>;
  hasKey: ReturnType<typeof vi.fn>;
  getPosition: ReturnType<typeof vi.fn>;
  getSpeed: ReturnType<typeof vi.fn>;
  isTouching: ReturnType<typeof vi.fn>;
  track: ReturnType<typeof vi.fn>;
};
let testRunner: CodeRunner;

beforeEach(() => {
  vi.clearAllMocks();
  mockTimer = {
    remove: vi.fn(),
    callback: undefined,
  };
  mockTimers = [];
  sleepCallback = undefined;

  scene = {
    time: {
      addEvent: vi.fn((config: any) => {
        const timer: MockTimer = {
          remove: vi.fn(),
          callback: () => config.callback.call(config.callbackScope),
        };

        mockTimer = timer;
        mockTimers.push(timer);
        return timer;
      }),
      delayedCall: vi.fn((_ms: number, callback: () => void) => {
        sleepCallback = callback;
      }),
    },
  };

  api = {
    moveRight: vi.fn(),
    moveLeft: vi.fn(),
    stop: vi.fn(),
    jump: vi.fn(),
    detect: vi.fn(),
    hasKey: vi.fn(() => false),
    getPosition: vi.fn(() => ({ x: 0, y: 0 })),
    getSpeed: vi.fn(() => ({ x: 0, y: 0 })),
    isTouching: vi.fn(() => false),
    track: vi.fn(),
  };

  testRunner = new CodeRunner(scene, api);
});

test('run should execute start()', async () => {
  await testRunner.run(`
    function start() {
      moveRight();
    }
  `);

  expect(api.moveRight).toHaveBeenCalledTimes(1);
});

test('run should execute update() on a timer when start() is absent', async () => {
  await testRunner.run(`
    function update() {
      moveLeft();
    }
  `);
  await mockTimer.callback?.();

  expect(api.moveLeft).toHaveBeenCalledTimes(1);
});

test('stop should remove the update timer and clear running state', async () => {
  await testRunner.run(`
    function update() {
      moveLeft();
    }
  `);

  mockTimer.remove.mockClear();
  testRunner.stop();

  expect(mockTimer.remove).toHaveBeenCalledTimes(1);
  expect(testRunner.isRunning()).toBe(false);
});

test('update ticks should not overlap while a previous tick sleeps', async () => {
  await testRunner.run(`
    function update() {
      sleep(100000);
      moveLeft();
    }
  `);

  const firstTick = mockTimer.callback?.();
  await mockTimer.callback?.();
  await mockTimer.callback?.();

  expect(api.moveLeft).not.toHaveBeenCalled();

  sleepCallback?.();
  await firstTick;

  expect(api.moveLeft).toHaveBeenCalledTimes(1);
});

test('an infinite loop should stop execution and emit code-error', async () => {
  const emitSpy = vi.spyOn(EventBus, 'emit');

  await testRunner.run(`
    function start() {
      while (true) {}
    }
  `);

  expect(emitSpy).toHaveBeenCalledWith(
    'code-error',
    expect.stringContaining('Infinite loop detected'),
  );
  expect(testRunner.isRunning()).toBe(false);
});

test('run should emit code-started before executing start()', async () => {
  const emitSpy = vi.spyOn(EventBus, 'emit');

  await testRunner.run(`
    function start() {
      moveRight();
    }
  `);

  expect(emitSpy).toHaveBeenCalledWith('code-started');
  expect(api.moveRight).toHaveBeenCalledTimes(1);
  expect(emitSpy.mock.invocationCallOrder[0]).toBeLessThan(
    api.moveRight.mock.invocationCallOrder[0],
  );
});

test('start() sleep should finish before the update timer is created', async () => {
  const runPromise = testRunner.run(`
    function start() {
      sleep(100);
      moveRight();
    }
    function update() {}
  `);

  expect(scene.time.addEvent).not.toHaveBeenCalled();
  sleepCallback?.();
  await runPromise;

  expect(api.moveRight).toHaveBeenCalledTimes(1);
  expect(scene.time.addEvent).toHaveBeenCalledTimes(1);
});

test('stopping during start sleep should cancel the remaining start code', async () => {
  const runPromise = testRunner.run(`
    function start() {
      sleep(100);
      moveRight();
    }
  `);

  testRunner.stop();
  sleepCallback?.();
  await runPromise;

  expect(api.moveRight).not.toHaveBeenCalled();
  expect(scene.time.addEvent).not.toHaveBeenCalled();
});

test('restarting should invalidate sleep from the previous start()', async () => {
  const oldRun = testRunner.run(`
    function start() {
      sleep(100);
      moveRight();
    }
  `);

  await testRunner.run(`
    function start() {
      moveLeft();
    }
  `);

  sleepCallback?.();
  await oldRun;

  expect(api.moveLeft).toHaveBeenCalledTimes(1);
  expect(api.moveRight).not.toHaveBeenCalled();
});

test('runtime update errors should stop execution and emit code-error', async () => {
  const emitSpy = vi.spyOn(EventBus, 'emit');

  await testRunner.run(`
    function update() {
      throw new Error('bad update');
    }
  `);

  mockTimer.remove.mockClear();
  await mockTimer.callback?.();

  expect(emitSpy).toHaveBeenCalledWith(
    'code-error',
    'Runtime error in update(): bad update',
  );
  expect(mockTimer.remove).toHaveBeenCalledTimes(1);
  expect(testRunner.isRunning()).toBe(false);
});

test('runtime start errors should emit code-error', async () => {
  const emitSpy = vi.spyOn(EventBus, 'emit');

  await testRunner.run(`
    function start() {
      throw new Error('bad start');
    }
  `);

  expect(emitSpy).toHaveBeenCalledWith('code-error', 'bad start');
  expect(testRunner.isRunning()).toBe(false);
});

test('recursive update errors should stop the runner and emit code-error', async () => {
  const emitSpy = vi.spyOn(EventBus, 'emit');

  await testRunner.run(`
    const recurse = () => recurse();
    function update() {
      recurse();
    }
  `);

  mockTimer.remove.mockClear();
  await mockTimer.callback?.();

  expect(emitSpy).toHaveBeenCalledWith(
    'code-error',
    expect.stringMatching(/^Runtime error in update\(\):/),
  );
  expect(mockTimer.remove).toHaveBeenCalledTimes(1);
  expect(testRunner.isRunning()).toBe(false);
});

test('compile syntax errors should emit code-error and stop execution', async () => {
  const emitSpy = vi.spyOn(EventBus, 'emit');

  await testRunner.run(`
    function start( {
      moveRight();
    }
  `);

  expect(emitSpy).toHaveBeenCalledWith('code-error', expect.any(String));
  expect(testRunner.isRunning()).toBe(false);
});

test('stopping during update sleep should skip later movement', async () => {
  await testRunner.run(`
    function update() {
      sleep(100);
      moveLeft();
    }
  `);

  const tick = mockTimer.callback?.();
  testRunner.stop();
  sleepCallback?.();
  await tick;

  expect(api.moveLeft).not.toHaveBeenCalled();
  expect(testRunner.isRunning()).toBe(false);
});

test('restarting during update sleep should cancel the previous update', async () => {
  await testRunner.run(`
    function update() {
      sleep(100);
      moveLeft();
    }
  `);

  const previousTick = mockTimer.callback?.();
  const previousSleepCallback = sleepCallback;

  await testRunner.run(`
    function update() {
      moveRight();
    }
  `);

  previousSleepCallback?.();
  await previousTick;

  expect(api.moveLeft).not.toHaveBeenCalled();
  await mockTimer.callback?.();
  expect(api.moveRight).toHaveBeenCalledTimes(1);
  expect(testRunner.isRunning()).toBe(true);
});

test('sleep should refresh post-tick state before and after the delay', async () => {
  const onPostTick = vi.fn();
  const runner = new CodeRunner(scene, api, onPostTick);

  const runPromise = runner.run(`
    function start() {
      sleep(50);
      moveRight();
    }
  `);

  expect(onPostTick).toHaveBeenCalledTimes(2);
  expect(scene.time.delayedCall).toHaveBeenCalledWith(
    50,
    expect.any(Function),
  );

  sleepCallback?.();
  expect(onPostTick).toHaveBeenCalledTimes(3);

  await runPromise;
  expect(onPostTick).toHaveBeenCalledTimes(4);
});

test('re-running should remove the old timer and keep the new timer active', async () => {
  await testRunner.run(`
    function update() {
      moveRight();
    }
  `);
  await testRunner.run(`
    function update() {
      moveLeft();
    }
  `);

  expect(scene.time.addEvent).toHaveBeenCalledTimes(2);
  expect(mockTimers[0].remove).toHaveBeenCalledTimes(1);
  expect(mockTimers[1].remove).not.toHaveBeenCalled();
  expect(testRunner.isRunning()).toBe(true);
});

test('a start-only script should not create an update timer', async () => {
  await testRunner.run(`
    function start() {
      moveRight();
    }
  `);

  expect(scene.time.addEvent).not.toHaveBeenCalled();
  expect(testRunner.isRunning()).toBe(false);
  expect(api.moveRight).toHaveBeenCalledTimes(1);
});

test('sleep should normalize each invalid duration to zero', async () => {
  const runPromise = testRunner.run(`
    function start() {
      sleep(NaN);
      sleep(-100);
      sleep("not-a-number");
      moveRight();
    }
  `);

  for (let i = 0; i < 3; i++) {
    await Promise.resolve();
    sleepCallback?.();
  }
  await runPromise;

  expect(scene.time.delayedCall).toHaveBeenNthCalledWith(
    1,
    0,
    expect.any(Function),
  );
  expect(scene.time.delayedCall).toHaveBeenNthCalledWith(
    2,
    0,
    expect.any(Function),
  );
  expect(scene.time.delayedCall).toHaveBeenNthCalledWith(
    3,
    0,
    expect.any(Function),
  );
  expect(scene.time.delayedCall).toHaveBeenCalledTimes(3);
});

test('triggerSignal interrupts running sleep, stuns for 500ms, runs signal(), resumes update(), and enforces 100ms cooldown', async () => {
  const delayedCalls: Array<{ ms: number; cb: () => void; remove: ReturnType<typeof vi.fn> }> = [];
  scene.time.delayedCall = vi.fn((ms: number, cb: () => void) => {
    const entry = { ms, cb, remove: vi.fn() };
    delayedCalls.push(entry);
    return entry;
  });

  const onStun = vi.fn();
  const onSleep = vi.fn();
  const runner = new CodeRunner(scene, api, undefined, onSleep, onStun);

  const runPromise = runner.run(`
    function start() {
      sleep(5000);
      moveLeft();
    }
    function update() {
      moveRight();
    }
    function signal() {
      stop();
    }
  `);

  expect(onSleep).toHaveBeenCalledWith(true);
  expect(delayedCalls).toHaveLength(1);
  expect(delayedCalls[0].ms).toBe(5000);

  // Trigger signal while start() is sleeping
  const signalPromise = runner.triggerSignal();

  // Previous sleep timer is removed, sleep indicator clears, stun starts for 500ms
  expect(delayedCalls[0].remove).toHaveBeenCalledOnce();
  expect(onSleep).toHaveBeenLastCalledWith(false);
  expect(onStun).toHaveBeenCalledWith(true);
  expect(runner.isStunned()).toBe(true);
  expect(delayedCalls).toHaveLength(2);
  expect(delayedCalls[1].ms).toBe(500);

  // Re-triggering during stun is ignored
  expect(await runner.triggerSignal()).toBe(false);
  expect(api.stop).not.toHaveBeenCalled();

  // Wait for interrupted start() to settle and verify moveLeft() never ran
  await runPromise;
  expect(api.moveLeft).not.toHaveBeenCalled();

  // Update ticks during stun are skipped
  await mockTimer.callback?.();
  expect(api.moveRight).not.toHaveBeenCalled();

  // Finish the 500ms stun -> stun ends, signal() runs, and 100ms cooldown starts
  delayedCalls[1].cb();
  expect(await signalPromise).toBe(true);
  expect(onStun).toHaveBeenLastCalledWith(false);
  expect(runner.isStunned()).toBe(false);
  expect(api.stop).toHaveBeenCalledTimes(1);
  expect(delayedCalls).toHaveLength(3);
  expect(delayedCalls[2].ms).toBe(100);

  // Re-triggering during the 100ms cooldown is rejected
  expect(await runner.triggerSignal()).toBe(false);

  // Normal update() ticks resume after signal() completes
  await mockTimer.callback?.();
  expect(api.moveRight).toHaveBeenCalledTimes(1);

  // Cooldown completes -> signal() can be triggered again
  delayedCalls[2].cb();
  const secondSignal = runner.triggerSignal();
  expect(runner.isStunned()).toBe(true);
  delayedCalls[3].cb();
  expect(await secondSignal).toBe(true);
  expect(api.stop).toHaveBeenCalledTimes(2);
});

test('triggerSignal can interrupt a sleeping signal() once the 100ms cooldown expires', async () => {
  const delayedCalls: Array<{ ms: number; cb: () => void; remove: ReturnType<typeof vi.fn> }> = [];
  scene.time.delayedCall = vi.fn((ms: number, cb: () => void) => {
    const entry = { ms, cb, remove: vi.fn() };
    delayedCalls.push(entry);
    return entry;
  });

  const runner = new CodeRunner(scene, api);
  await runner.run(`
    function update() {}
    function signal() {
      moveLeft();
      sleep(3000);
      moveRight();
    }
  `);

  const firstSignal = runner.triggerSignal();
  // Finish 500ms stun -> starts 100ms cooldown (delayedCalls[1]) and sleep(3000) (delayedCalls[2])
  delayedCalls[0].cb();
  await Promise.resolve();
  expect(api.moveLeft).toHaveBeenCalledTimes(1);
  expect(delayedCalls[1].ms).toBe(100);
  expect(delayedCalls[2].ms).toBe(3000);

  // Cooldown finishes while signal() is still sleeping -> second signal() interrupts immediately
  delayedCalls[1].cb();
  const secondSignal = runner.triggerSignal();
  expect(delayedCalls[2].remove).toHaveBeenCalledOnce();
  expect(runner.isStunned()).toBe(true);
  expect(await firstSignal).toBe(false);
  expect(api.moveRight).not.toHaveBeenCalled();

  // Finish second stun and second sleep
  delayedCalls[3].cb();
  await Promise.resolve();
  delayedCalls[5].cb();
  expect(await secondSignal).toBe(true);
  expect(api.moveLeft).toHaveBeenCalledTimes(2);
  expect(api.moveRight).toHaveBeenCalledTimes(1);
});

test('fixed-step clock fires sleep() and update() on exact 60Hz step boundaries', async () => {
  const runner = new CodeRunner(scene, api, undefined, undefined, undefined, true);
  const runPromise = runner.run(`
    function start() {
      moveRight();
      sleep(100);
      jump();
    }
    function update() {
      moveLeft();
    }
  `);

  expect(api.moveRight).toHaveBeenCalledTimes(1);
  expect(api.jump).not.toHaveBeenCalled();

  const stepMs = 1000 / 60;
  // 5 steps = 83.33ms -> still sleeping
  for (let i = 0; i < 5; i++) {
    runner.stepClock(stepMs);
  }
  await Promise.resolve();
  expect(api.jump).not.toHaveBeenCalled();

  // 6th step = 100.0ms -> sleep finishes and update loop starts
  runner.stepClock(stepMs);
  await runPromise;
  expect(api.jump).toHaveBeenCalledTimes(1);
  expect(api.moveLeft).not.toHaveBeenCalled();

  // Next 6 steps = 100.0ms -> first update() tick fires
  for (let i = 0; i < 6; i++) {
    runner.stepClock(stepMs);
  }
  await Promise.resolve();
  expect(api.moveLeft).toHaveBeenCalledTimes(1);

  runner.stop();
});
