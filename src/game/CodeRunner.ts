import { EventBus } from './EventBus';

export interface RobotAPI {
    moveRight: () => void;
    moveLeft: () => void;
    stop: () => void;
    jump: () => void;
    detect: (angle?: number, type?: string, maxDistance?: number) => number | boolean | undefined;
    hasKey: () => boolean;
    getPosition: () => { x: number; y: number };
    getSpeed: () => { x: number; y: number };
    isTouching: (type?: string) => boolean;
    track: (label: string, valueOrGetter?: any) => void;
}

export interface CompiledScript {
    start: (() => Promise<void> | void) | null;
    update: (() => Promise<void> | void) | null;
    signal: (() => Promise<void> | void) | null;
}

/**
 * Injects infinite loop protection into while, for, and do...while loops.
 * 
 * - Declares a single `let __loopCount = 0;` at the top of the function and resets it in update() and start(),
 *   so unbraced conditionals (e.g. if (c) while (x) { ... }) are not broken by local declarations.
 * - Supports braceless loops (e.g. while(true); or while(true) moveRight();)
 *   by wrapping their bodies into braces { ... }.
 * - Supports do...while loops (e.g. do { ... } while(...) or do stmt; while(...)).
 * - Accurately pairs parentheses for any level of nested parentheses in conditions.
 */
export function injectLoopProtection(code: string): string {
    let loopCount = 0;
    const guard = 'if (++__loopCount > 10000) throw new Error("Infinite loop detected: exceeded 10,000 iterations in a single tick"); ';

    function transformLoops(source: string): string {
        let output = '';
        let i = 0;
        const n = source.length;
        let doWhileDepth = 0;

        function isIdent(ch: string): boolean {
            return /[a-zA-Z0-9_$]/.test(ch);
        }

        function skipSpaceAndComments(pos: number): number {
            while (pos < n) {
                const ch = source[pos];
                if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
                    pos++;
                } else if (ch === '/' && source[pos + 1] === '/') {
                    pos += 2;
                    while (pos < n && source[pos] !== '\n') pos++;
                } else if (ch === '/' && source[pos + 1] === '*') {
                    pos += 2;
                    while (pos < n && !(source[pos] === '*' && source[pos + 1] === '/')) pos++;
                    pos += 2;
                } else {
                    break;
                }
            }
            return pos;
        }

        function findMatchingParen(openPos: number): number {
            let depth = 1;
            let p = openPos + 1;
            while (p < n && depth > 0) {
                const ch = source[p];
                if (ch === '"' || ch === "'" || ch === '`') {
                    const quote = ch;
                    p++;
                    while (p < n && source[p] !== quote) {
                        if (source[p] === '\\') p++;
                        p++;
                    }
                    p++;
                } else if (ch === '/' && source[p + 1] === '/') {
                    p += 2;
                    while (p < n && source[p] !== '\n') p++;
                } else if (ch === '/' && source[p + 1] === '*') {
                    p += 2;
                    while (p < n && !(source[p] === '*' && source[p + 1] === '/')) p++;
                    p += 2;
                } else if (ch === '(') {
                    depth++;
                    p++;
                } else if (ch === ')') {
                    depth--;
                    p++;
                } else {
                    p++;
                }
            }
            return p - 1;
        }

        const REGEX_PREV_KEYWORDS = new Set([
            'return', 'case', 'throw', 'typeof', 'void', 'delete',
            'in', 'instanceof', 'new', 'of', 'else', 'do', 'await', 'yield',
        ]);

        function canStartRegex(prevToken: string): boolean {
            if (prevToken === '') return true;
            if (REGEX_PREV_KEYWORDS.has(prevToken)) return true;
            return prevToken.length === 1 && '(=,:;[!&|?{}~^+-*%<>'.includes(prevToken);
        }

        function findMatchingBrace(openBracePos: number): number {
            let depth = 1;
            let p = openBracePos + 1;
            while (p < n && depth > 0) {
                const ch = source[p];
                if (ch === '"' || ch === "'") {
                    const quote = ch;
                    p++;
                    while (p < n && source[p] !== quote) {
                        if (source[p] === '\\') p++;
                        p++;
                    }
                    p++;
                } else if (ch === '`') {
                    p++;
                    while (p < n && source[p] !== '`') {
                        if (source[p] === '\\') {
                            p += 2;
                        } else if (source[p] === '$' && source[p + 1] === '{') {
                            p = findMatchingBrace(p + 1) + 1;
                        } else {
                            p++;
                        }
                    }
                    p++;
                } else if (ch === '/' && source[p + 1] === '/') {
                    p += 2;
                    while (p < n && source[p] !== '\n') p++;
                } else if (ch === '/' && source[p + 1] === '*') {
                    p += 2;
                    while (p < n && !(source[p] === '*' && source[p + 1] === '/')) p++;
                    p += 2;
                } else if (ch === '{') {
                    depth++;
                    p++;
                } else if (ch === '}') {
                    depth--;
                    p++;
                } else {
                    p++;
                }
            }
            return p - 1;
        }

        function findStatementEnd(pos: number): number {
            const start = skipSpaceAndComments(pos);
            if (matchesKeyword(start, 'if')) {
                const openParen = source.indexOf('(', start + 2);
                if (openParen !== -1) {
                    const closeParen = findMatchingParen(openParen);
                    const thenEnd = findStatementEnd(closeParen + 1);
                    const afterThen = skipSpaceAndComments(thenEnd);
                    if (matchesKeyword(afterThen, 'else')) {
                        return findStatementEnd(afterThen + 4);
                    }
                    return thenEnd;
                }
            }

            let parenDepth = 0;
            let braceDepth = 0;
            let p = start;
            while (p < n) {
                const ch = source[p];
                if (ch === '"' || ch === "'" || ch === '`') {
                    const quote = ch;
                    p++;
                    while (p < n && source[p] !== quote) {
                        if (source[p] === '\\') p++;
                        p++;
                    }
                    p++;
                } else if (ch === '/' && source[p + 1] === '/') {
                    p += 2;
                    while (p < n && source[p] !== '\n') p++;
                } else if (ch === '/' && source[p + 1] === '*') {
                    p += 2;
                    while (p < n && !(source[p] === '*' && source[p + 1] === '/')) p++;
                    p += 2;
                } else if (ch === '(') {
                    parenDepth++;
                    p++;
                } else if (ch === ')') {
                    parenDepth = Math.max(0, parenDepth - 1);
                    p++;
                } else if (ch === '{') {
                    braceDepth++;
                    p++;
                } else if (ch === '}') {
                    braceDepth = Math.max(0, braceDepth - 1);
                    p++;
                    if (braceDepth === 0 && parenDepth === 0) {
                        return p;
                    }
                } else if (ch === ';' && parenDepth === 0 && braceDepth === 0) {
                    return p + 1;
                } else {
                    p++;
                }
            }
            return p;
        }

        function matchesKeyword(pos: number, word: string): boolean {
            if (!source.startsWith(word, pos)) return false;
            const prev = pos > 0 ? source[pos - 1] : ' ';
            const next = pos + word.length < n ? source[pos + word.length] : ' ';
            return !isIdent(prev) && !isIdent(next);
        }

        let lastToken = '';

        while (i < n) {
            const ch = source[i];

            // 1. Strings (single and double quotes)
            if (ch === '"' || ch === "'") {
                const quote = ch;
                output += quote;
                i++;
                while (i < n && source[i] !== quote) {
                    if (source[i] === '\\') {
                        output += source[i++];
                    }
                    if (i < n) output += source[i++];
                }
                if (i < n) output += source[i++];
                lastToken = 'literal';
                continue;
            }

            // 1b. Template literals (recursively transform ${...} interpolations)
            if (ch === '`') {
                output += '`';
                i++;
                while (i < n && source[i] !== '`') {
                    if (source[i] === '\\') {
                        output += source[i++];
                        if (i < n) output += source[i++];
                    } else if (source[i] === '$' && source[i + 1] === '{') {
                        output += '${';
                        const closeBrace = findMatchingBrace(i + 1);
                        output += transformLoops(source.slice(i + 2, closeBrace));
                        output += '}';
                        i = closeBrace + 1;
                    } else {
                        output += source[i++];
                    }
                }
                if (i < n) output += source[i++];
                lastToken = 'literal';
                continue;
            }

            // 2. Line comment
            if (ch === '/' && source[i + 1] === '/') {
                while (i < n && source[i] !== '\n') {
                    output += source[i++];
                }
                continue;
            }

            // 3. Block comment
            if (ch === '/' && source[i + 1] === '*') {
                output += '/*';
                i += 2;
                while (i < n && !(source[i] === '*' && source[i + 1] === '/')) {
                    output += source[i++];
                }
                if (i < n) {
                    output += '*/';
                    i += 2;
                }
                continue;
            }

            // 3b. Regex literal
            if (ch === '/' && canStartRegex(lastToken)) {
                output += '/';
                i++;
                let inCharClass = false;
                while (i < n) {
                    const rch = source[i];
                    if (rch === '\\') {
                        output += source[i++];
                        if (i < n) output += source[i++];
                    } else if (rch === '[') {
                        inCharClass = true;
                        output += source[i++];
                    } else if (rch === ']') {
                        inCharClass = false;
                        output += source[i++];
                    } else if (rch === '/' && !inCharClass) {
                        output += source[i++];
                        while (i < n && /[a-z]/i.test(source[i])) {
                            output += source[i++];
                        }
                        break;
                    } else if (rch === '\n') {
                        break;
                    } else {
                        output += source[i++];
                    }
                }
                lastToken = 'literal';
                continue;
            }

            // 4. do ... while loops
            if (matchesKeyword(i, 'do')) {
                loopCount++;
                doWhileDepth++;
                output += 'do';
                i += 2;

                const afterDo = skipSpaceAndComments(i);
                output += source.slice(i, afterDo);
                i = afterDo;

                if (source[i] === '{') {
                    output += `{ ${guard}`;
                    i++;
                } else {
                    const stmtEnd = findStatementEnd(i);
                    const stmt = source.slice(i, stmtEnd);
                    output += `{ ${guard}${transformLoops(stmt)} }`;
                    i = stmtEnd;
                }
                continue;
            }

            // 5. while or for loops
            if (matchesKeyword(i, 'while') || matchesKeyword(i, 'for')) {
                const isWhile = matchesKeyword(i, 'while');
                const word = isWhile ? 'while' : 'for';

                if (isWhile && doWhileDepth > 0) {
                    doWhileDepth--;
                    output += 'while';
                    i += 5;
                    continue;
                }

                loopCount++;
                output += word;
                i += word.length;

                const openParen = source.indexOf('(', i);
                if (openParen === -1) {
                    continue;
                }

                output += source.slice(i, openParen + 1);
                const closeParen = findMatchingParen(openParen);
                output += source.slice(openParen + 1, closeParen + 1);
                i = closeParen + 1;

                const afterParen = skipSpaceAndComments(i);
                output += source.slice(i, afterParen);
                i = afterParen;

                if (source[i] === '{') {
                    output += `{ ${guard}`;
                    i++;
                } else if (source[i] === ';') {
                    output += `{ ${guard}}`;
                    i++;
                } else {
                    const stmtEnd = findStatementEnd(i);
                    const stmt = source.slice(i, stmtEnd);
                    output += `{ ${guard}${transformLoops(stmt)} }`;
                    i = stmtEnd;
                }
                lastToken = '}';
                continue;
            }

            if (isIdent(ch)) {
                const wordStart = i;
                while (i < n && isIdent(source[i])) {
                    i++;
                }
                const word = source.slice(wordStart, i);
                output += word;
                lastToken = word;
                continue;
            }

            if (ch !== ' ' && ch !== '\t' && ch !== '\r' && ch !== '\n') {
                lastToken = ch;
            }
            output += ch;
            i++;
        }

        return output;
    }

    const transformed = transformLoops(code);

    if (loopCount === 0) {
        return code;
    }

    let result = `let __loopCount = 0;\n${transformed}`;
    result = result.replace(
        /\b(async\s+)?function\s+(update|start|signal)\s*\(([^)]*)\)\s*\{/g,
        `$1function $2($3) { __loopCount = 0; `
    );

    return result;
}

/**
 * Applies `transform` only to JavaScript code outside of strings and comments,
 * while recursively transforming expressions inside template literal `${...}` blocks.
 */
function mapOutsideStringsAndComments(
    code: string,
    transform: (segment: string) => string
): string {
    let output = '';
    let codeBuf = '';
    let i = 0;
    const n = code.length;

    const flush = () => {
        if (codeBuf.length > 0) {
            output += transform(codeBuf);
            codeBuf = '';
        }
    };

    const findMatchingBrace = (openPos: number): number => {
        let depth = 1;
        let p = openPos + 1;
        while (p < n && depth > 0) {
            const ch = code[p];
            if (ch === '"' || ch === "'") {
                const quote = ch;
                p++;
                while (p < n && code[p] !== quote) {
                    if (code[p] === '\\') p++;
                    p++;
                }
                p++;
            } else if (ch === '`') {
                p++;
                while (p < n && code[p] !== '`') {
                    if (code[p] === '\\') {
                        p += 2;
                    } else if (code[p] === '$' && code[p + 1] === '{') {
                        p = findMatchingBrace(p + 1) + 1;
                    } else {
                        p++;
                    }
                }
                p++;
            } else if (ch === '/' && code[p + 1] === '/') {
                p += 2;
                while (p < n && code[p] !== '\n') p++;
            } else if (ch === '/' && code[p + 1] === '*') {
                p += 2;
                while (p < n && !(code[p] === '*' && code[p + 1] === '/')) p++;
                p += 2;
            } else if (ch === '{') {
                depth++;
                p++;
            } else if (ch === '}') {
                depth--;
                p++;
            } else {
                p++;
            }
        }
        return p - 1;
    };

    while (i < n) {
        const ch = code[i];

        if (ch === '"' || ch === "'") {
            flush();
            const quote = ch;
            output += quote;
            i++;
            while (i < n && code[i] !== quote) {
                if (code[i] === '\\') {
                    output += code[i++];
                }
                if (i < n) output += code[i++];
            }
            if (i < n) output += code[i++];
            continue;
        }

        if (ch === '`') {
            flush();
            output += '`';
            i++;
            while (i < n && code[i] !== '`') {
                if (code[i] === '\\') {
                    output += code[i++];
                    if (i < n) output += code[i++];
                } else if (code[i] === '$' && code[i + 1] === '{') {
                    output += '${';
                    const closeBrace = findMatchingBrace(i + 1);
                    output += mapOutsideStringsAndComments(code.slice(i + 2, closeBrace), transform);
                    output += '}';
                    i = closeBrace + 1;
                } else {
                    output += code[i++];
                }
            }
            if (i < n) output += code[i++];
            continue;
        }

        if (ch === '/' && code[i + 1] === '/') {
            flush();
            while (i < n && code[i] !== '\n') {
                output += code[i++];
            }
            continue;
        }

        if (ch === '/' && code[i + 1] === '*') {
            flush();
            output += '/*';
            i += 2;
            while (i < n && !(code[i] === '*' && code[i + 1] === '/')) {
                output += code[i++];
            }
            if (i < n) {
                output += '*/';
                i += 2;
            }
            continue;
        }

        codeBuf += ch;
        i++;
    }

    flush();
    return output;
}

/**
 * Automatically transforms player code so they can call sleep(ms) without writing async/await.
 * Converts function declarations and arrow helper functions to async and prefixes calls to
 * sleep() and user-defined helper functions with await (ignoring strings and comments).
 */
export function injectAsyncSleep(code: string): string {
    // 1. Collect all declared function and arrow helper names outside strings and comments
    const userFnNames = new Set<string>();
    mapOutsideStringsAndComments(code, (segment) => {
        const fnDeclRegex = /\bfunction\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\(/g;
        let match: RegExpExecArray | null;
        while ((match = fnDeclRegex.exec(segment)) !== null) {
            userFnNames.add(match[1]);
        }

        const arrowDeclRegex =
            /\b(?:const|let|var)\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*=\s*(?:async\s+)?(?:\([^)]*\)|[a-zA-Z_$][a-zA-Z0-9_$]*)\s*=>/g;
        while ((match = arrowDeclRegex.exec(segment)) !== null) {
            userFnNames.add(match[1]);
        }
        return segment;
    });

    // 2. Transform only code outside strings and comments
    return mapOutsideStringsAndComments(code, (segment) => {
        // Convert standard function declarations to async function
        let transformed = segment.replace(
            /\b(?<!async\s+)function\s+([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\(/g,
            'async function $1('
        );

        // Convert arrow helper declarations to async arrows
        transformed = transformed.replace(
            /(\b(?:const|let|var)\s+[a-zA-Z_$][a-zA-Z0-9_$]*\s*=\s*)(?!async\b)(\([^)]*\)|[a-zA-Z_$][a-zA-Z0-9_$]*)\s*=>/g,
            '$1async $2 =>'
        );

        // Prefix sleep(...) calls with await
        transformed = transformed.replace(/(?<!await\s+)\bsleep\s*\(/g, 'await sleep(');

        // Prefix calls to user-defined functions with await
        for (const fnName of userFnNames) {
            const escapedName = fnName.replace(/\$/g, '\\$');
            const callRegex = new RegExp(`(?<!\\b(?:function|await)\\s+)(?<!\\.)\\b${escapedName}\\s*\\(`, 'g');
            transformed = transformed.replace(callRegex, `await ${fnName}(`);
        }

        return transformed;
    });
}

/**
 * Automatically transforms single-argument `track('myVar')` or `track(myVar)` calls
 * into `track('myVar', () => myVar)` outside of strings and comments.
 */
export function injectTrackGetters(code: string): string {
    const trackCallAtPos = /^track\s*\(\s*(['"]?)([a-zA-Z_$][a-zA-Z0-9_$]*)\1\s*\)/;
    let output = '';
    let i = 0;
    const n = code.length;

    while (i < n) {
        const ch = code[i];

        if (ch === '"' || ch === "'" || ch === '`') {
            const quote = ch;
            output += quote;
            i++;
            while (i < n && code[i] !== quote) {
                if (code[i] === '\\') {
                    output += code[i++];
                }
                if (i < n) output += code[i++];
            }
            if (i < n) output += code[i++];
            continue;
        }

        if (ch === '/' && code[i + 1] === '/') {
            while (i < n && code[i] !== '\n') {
                output += code[i++];
            }
            continue;
        }

        if (ch === '/' && code[i + 1] === '*') {
            output += '/*';
            i += 2;
            while (i < n && !(code[i] === '*' && code[i + 1] === '/')) {
                output += code[i++];
            }
            if (i < n) {
                output += '*/';
                i += 2;
            }
            continue;
        }

        if (
            ch === 't' &&
            (i === 0 || !/[a-zA-Z0-9_$]/.test(code[i - 1]))
        ) {
            const match = trackCallAtPos.exec(code.slice(i));
            if (match) {
                const varName = match[2];
                output += `track('${varName}', () => ${varName})`;
                i += match[0].length;
                continue;
            }
        }

        output += ch;
        i++;
    }

    return output;
}

/**
 * Compiles player code inside a sandboxed factory function with shadowed globals.
 * Extracts both `start` (optional) and `update` functions.
 *
 * HOW THE SANDBOX WORKS:
 * 1. Global browser objects (window, document, fetch, eval, Function, globalThis, self)
 *    are declared as formal parameters and passed as `undefined`.
 * 2. An inner IIFE enforces `"use strict";` so undeclared variables (e.g. `x = 5;`)
 *    throw a ReferenceError instead of polluting the global window object.
 * 3. By keeping `"use strict";` inside the inner IIFE, having `eval` in the outer
 *    parameter list is 100% valid ECMAScript and does not cause a SyntaxError.
 */
export function compilePlayerCode(
    rawCode: string,
    api: RobotAPI,
    sleepFn: (ms: number) => Promise<void>
): CompiledScript {
    // 1. Auto-async sleep transformation for update() and start()
    let preparedCode = injectAsyncSleep(rawCode);

    // 2. Loop counter protection with single top-level __loopCount
    preparedCode = injectLoopProtection(preparedCode);

    // 3. Track getters transformation
    preparedCode = injectTrackGetters(preparedCode);

    // 4. Construct sandboxed function factory
    const createPlayerScope = new Function(
        'moveRight',
        'moveLeft',
        'stop',
        'jump',
        'detect',
        'hasKey',
        'getPosition',
        'getSpeed',
        'isTouching',
        'track',
        'sleep',
        'window',
        'document',
        'fetch',
        'eval',
        'Function',
        'globalThis',
        'self',
        `
        return (function() {
            "use strict";
            ${preparedCode}
            return {
                start: typeof start === 'function' ? start : null,
                update: typeof update === 'function' ? update : null,
                signal: typeof signal === 'function' ? signal : null
            };
        })();
        `
    );

    // Execute the factory once to establish player closure scope
    const script: CompiledScript = createPlayerScope(
        api.moveRight,
        api.moveLeft,
        api.stop,
        api.jump,
        api.detect,
        api.hasKey,
        api.getPosition,
        api.getSpeed,
        api.isTouching,
        api.track,
        sleepFn,
        undefined, // shadows window
        undefined, // shadows document
        undefined, // shadows fetch
        undefined, // shadows eval
        undefined, // shadows Function
        undefined, // shadows globalThis
        undefined  // shadows self
    );

    if (!script.update && !script.start && !script.signal) {
        throw new Error(
            "No update(), start(), or signal() function found. Please define 'function update() { ... }', 'function start() { ... }', or 'function signal() { ... }'."
        );
    }

    return script;
}

interface TimerHandle {
    remove: (dispatchCallback?: boolean) => void;
}

interface FixedTimerEntry {
    dueAtMs: number;
    intervalMs?: number;
    callback: () => void;
    cancelled: boolean;
}

interface PendingDelay {
    timer: TimerHandle | null | undefined;
    reject: (err: Error) => void;
}

/**
 * Manages player code lifecycle: compilation, sequential start() execution,
 * fixed tick loop (100ms), on-demand signal() interrupts with stun/cooldown,
 * and error handling.
 */
export class CodeRunner {
    private scene: Phaser.Scene;
    private api: RobotAPI;
    private onPostTick?: () => void;
    private onSleepStateChange?: (isSleeping: boolean) => void;
    private onStunStateChange?: (isStunned: boolean) => void;
    private isUpdating: boolean = false;
    private isSignalActive: boolean = false;
    private isStunnedState: boolean = false;
    private isSignalOnCooldown: boolean = false;
    private activeSleepCount: number = 0;
    private pendingDelays: Set<PendingDelay> = new Set();
    private signalCooldownTimer: TimerHandle | null | undefined = null;
    private currentRunId: number = 0;
    private currentExecId: number = 0;
    private playerUpdateFn: (() => Promise<void> | void) | null = null;
    private playerSignalFn: (() => Promise<void> | void) | null = null;
    private codeTimer: TimerHandle | null = null;
    private readonly useFixedStepClock: boolean;
    private simTimeMs: number = 0;
    private fixedTimers: FixedTimerEntry[] = [];
    private readonly tickIntervalMs: number = 100;
    private readonly signalStunDurationMs: number = 500;
    private readonly signalCooldownMs: number = 100;

    constructor(
        scene: Phaser.Scene,
        api: RobotAPI,
        onPostTick?: () => void,
        onSleepStateChange?: (isSleeping: boolean) => void,
        onStunStateChange?: (isStunned: boolean) => void,
        useFixedStepClock: boolean = false
    ) {
        this.scene = scene;
        this.api = api;
        this.onPostTick = onPostTick;
        this.onSleepStateChange = onSleepStateChange;
        this.onStunStateChange = onStunStateChange;
        this.useFixedStepClock = useFixedStepClock;
    }

    /**
     * Advances the fixed-step simulation clock by `deltaMs` (called from Arcade Physics WORLD_STEP).
     * Fires any sleep/stun/cooldown/update timers whose scheduled due time has been reached.
     */
    public stepClock(deltaMs: number): void {
        if (!this.useFixedStepClock || deltaMs <= 0) return;
        this.simTimeMs += deltaMs;

        const due: FixedTimerEntry[] = [];
        for (const entry of this.fixedTimers) {
            if (!entry.cancelled && entry.dueAtMs <= this.simTimeMs + 1e-6) {
                due.push(entry);
            }
        }

        for (const entry of due) {
            if (entry.cancelled) continue;
            if (entry.intervalMs !== undefined) {
                entry.dueAtMs += entry.intervalMs;
            } else {
                entry.cancelled = true;
            }
            entry.callback();
        }

        this.fixedTimers = this.fixedTimers.filter((entry) => !entry.cancelled);
    }

    private scheduleDelay(ms: number, callback: () => void): TimerHandle | null | undefined {
        if (this.useFixedStepClock) {
            const entry: FixedTimerEntry = {
                dueAtMs: this.simTimeMs + ms,
                callback,
                cancelled: false,
            };
            this.fixedTimers.push(entry);
            return {
                remove: () => {
                    entry.cancelled = true;
                },
            };
        }
        return this.scene.time.delayedCall(ms, callback);
    }

    private scheduleLoop(intervalMs: number, callback: () => unknown): TimerHandle {
        if (this.useFixedStepClock) {
            const entry: FixedTimerEntry = {
                dueAtMs: this.simTimeMs + intervalMs,
                intervalMs,
                callback: () => {
                    callback.call(this);
                },
                cancelled: false,
            };
            this.fixedTimers.push(entry);
            return {
                remove: () => {
                    entry.cancelled = true;
                },
            };
        }
        return this.scene.time.addEvent({
            delay: intervalMs,
            callback,
            callbackScope: this,
            loop: true,
        });
    }

    /**
     * Cancels all pending sleep/stun delays and rejects their promises immediately
     * so interrupted start()/update() executions stop cleanly without waiting for old timers.
     */
    private abortPendingDelays(): void {
        this.currentExecId++;

        if (this.pendingDelays.size > 0) {
            const entries = Array.from(this.pendingDelays);
            this.pendingDelays.clear();
            for (const entry of entries) {
                entry.timer?.remove?.(false);
                entry.reject(new Error('__EXECUTION_ABORTED__'));
            }
        }

        if (this.activeSleepCount > 0) {
            this.activeSleepCount = 0;
            this.onSleepStateChange?.(false);
        }
    }

    private setStunned(stunned: boolean): void {
        if (this.isStunnedState === stunned) return;
        this.isStunnedState = stunned;
        this.onStunStateChange?.(stunned);
    }

    /**
     * Pauses player execution for `ms` milliseconds using Phaser's clock timer.
     * If the execution was stopped, restarted, or interrupted by signal() while sleeping,
     * rejects with __EXECUTION_ABORTED__ to cancel remaining operations.
     */
    private sleep(ms: number, runId: number, execId: number): Promise<void> {
        // Immediately refresh tracked variables so values set right before sleep() are visible during the pause
        this.onPostTick?.();

        const safeMs = Math.max(0, Number(ms) || 0);
        const wasSleeping = this.activeSleepCount > 0;
        this.activeSleepCount++;
        if (!wasSleeping) {
            this.onSleepStateChange?.(true);
        }

        return new Promise<void>((resolve, reject) => {
            const entry: PendingDelay = { timer: null, reject };
            this.pendingDelays.add(entry);

            entry.timer = this.scheduleDelay(safeMs, () => {
                this.pendingDelays.delete(entry);

                // If runId or execId changed while waiting (Stop/Run/signal interrupt), abort immediately
                if (this.currentRunId !== runId || this.currentExecId !== execId) {
                    reject(new Error('__EXECUTION_ABORTED__'));
                    return;
                }

                this.activeSleepCount = Math.max(0, this.activeSleepCount - 1);
                if (this.activeSleepCount === 0) {
                    this.onSleepStateChange?.(false);
                }

                // Keep HUD fresh when sleep finishes
                this.onPostTick?.();
                resolve();
            });
        });
    }

    /**
     * Waits for the signal stun duration using Phaser's clock timer (so Pause freezes it)
     * without emitting sleep "z" particle indicators.
     */
    private waitStun(ms: number, runId: number, execId: number): Promise<void> {
        return new Promise<void>((resolve, reject) => {
            const entry: PendingDelay = { timer: null, reject };
            this.pendingDelays.add(entry);

            entry.timer = this.scheduleDelay(ms, () => {
                this.pendingDelays.delete(entry);

                if (this.currentRunId !== runId || this.currentExecId !== execId) {
                    reject(new Error('__EXECUTION_ABORTED__'));
                    return;
                }

                resolve();
            });
        });
    }

    private ensureUpdateTimerStarted(): void {
        if (!this.playerUpdateFn || this.codeTimer) return;
        this.codeTimer = this.scheduleLoop(this.tickIntervalMs, this.executeTick);
    }

    private startSignalCooldown(runId: number): void {
        this.signalCooldownTimer?.remove?.(false);
        this.isSignalOnCooldown = true;
        this.signalCooldownTimer = this.scheduleDelay(
            this.signalCooldownMs,
            () => {
                if (this.currentRunId !== runId) return;
                this.isSignalOnCooldown = false;
                this.signalCooldownTimer = null;
            }
        );
    }

    /**
     * Approach 1: Sequential Blocking Execution
     * 1. Compiles script.
     * 2. If start() exists, awaits it to completion (supporting sleep).
     * 3. Once start() completes (or is interrupted by signal()), starts the 100ms update() tick timer.
     */
    async run(rawCode: string): Promise<void> {
        this.stop();

        const runId = ++this.currentRunId;
        const startExecId = ++this.currentExecId;

        // Immediately notify React UI that execution has started
        EventBus.emit('code-started');

        try {
            const script = compilePlayerCode(
                rawCode,
                this.api,
                (ms: number) => this.sleep(ms, runId, this.currentExecId)
            );

            this.playerUpdateFn = script.update;
            this.playerSignalFn = script.signal;

            // Execute initial evaluation for tracked variables
            this.onPostTick?.();

            // Run start() if defined, blocking until it finishes
            if (script.start) {
                this.isUpdating = true;
                try {
                    await script.start();
                    if (this.currentRunId === runId && this.currentExecId === startExecId) {
                        this.onPostTick?.();
                    }
                } catch (err: any) {
                    if (
                        err?.message === '__EXECUTION_ABORTED__' &&
                        this.currentRunId === runId
                    ) {
                        // start() was interrupted by signal(); keep the run alive so update() can run after signal()
                    } else {
                        throw err;
                    }
                } finally {
                    if (this.currentRunId === runId && this.currentExecId === startExecId) {
                        this.isUpdating = false;
                    }
                }
            }

            // Check if player clicked Stop/Reset while start() was running or sleeping
            if (this.currentRunId !== runId) {
                return;
            }

            // If an update() function was provided, start the recurring tick loop
            this.ensureUpdateTimerStarted();
        } catch (err: any) {
            // Silently ignore aborted execution caused by clicking stop while sleeping
            if (err?.message === '__EXECUTION_ABORTED__') {
                return;
            }
            this.stop();
            EventBus.emit('code-error', err?.message || String(err));
        }
    }

    /**
     * Triggers the player's optional signal() function on demand (e.g. Spacebar).
     * Stops any currently running start(), update(), or sleeping signal() execution,
     * stuns the robot for 500ms (pausing both movement and code execution), runs signal(),
     * and enforces a 100ms cooldown once the stun ends.
     * Returns true if signal() was accepted and started, or false if unavailable/stunned/on cooldown.
     */
    async triggerSignal(): Promise<boolean> {
        if (
            !this.playerSignalFn ||
            this.isStunnedState ||
            this.isSignalOnCooldown
        ) {
            return false;
        }

        const runId = this.currentRunId;
        const signalFn = this.playerSignalFn;

        // Interrupt any active start(), update(), or previous sleeping signal() immediately
        this.abortPendingDelays();
        this.isUpdating = false;
        this.isSignalActive = true;

        const signalExecId = this.currentExecId;

        try {
            // 1. Stun phase: pause code execution and movement for 500ms
            this.setStunned(true);
            await this.waitStun(this.signalStunDurationMs, runId, signalExecId);

            if (this.currentRunId !== runId || this.currentExecId !== signalExecId) {
                return false;
            }

            // 2. Stun ends: start the short cooldown and run the player's signal() function
            this.setStunned(false);
            this.startSignalCooldown(runId);
            await signalFn();

            if (this.currentRunId === runId && this.currentExecId === signalExecId) {
                this.onPostTick?.();
            }
        } catch (err: any) {
            if (err?.message === '__EXECUTION_ABORTED__') {
                return false;
            }
            this.stop();
            EventBus.emit(
                'code-error',
                `Runtime error in signal(): ${err?.message || String(err)}`
            );
            return false;
        } finally {
            if (this.currentRunId === runId && this.currentExecId === signalExecId) {
                this.setStunned(false);
                this.isSignalActive = false;
                // If start() was interrupted before arming update(), ensure update() resumes now
                this.ensureUpdateTimerStarted();
            }
        }

        return true;
    }

    /**
     * Executes on every timer tick (every 100ms).
     * Prevents overlapping ticks: if a previous update() is still awaiting sleep()
     * or a signal() stun/execution is active, the new tick is safely skipped.
     */
    private async executeTick(): Promise<void> {
        if (!this.playerUpdateFn || this.isUpdating || this.isSignalActive) return;

        const tickRunId = this.currentRunId;
        const tickExecId = this.currentExecId;
        this.isUpdating = true;
        try {
            await this.playerUpdateFn();
            if (this.currentRunId === tickRunId && this.currentExecId === tickExecId) {
                this.onPostTick?.();
            }
        } catch (err: any) {
            // Silently ignore aborted promises caused by stopping/restarting/signal interrupt while sleeping
            if (err?.message === '__EXECUTION_ABORTED__') {
                return;
            }
            this.stop();
            EventBus.emit('code-error', `Runtime error in update(): ${err?.message || String(err)}`);
        } finally {
            if (this.currentRunId === tickRunId && this.currentExecId === tickExecId) {
                this.isUpdating = false;
            }
        }
    }

    stop(): void {
        // Increment runId and abort pending delays to invalidate any in-flight sleep/stun promises
        this.currentRunId++;
        this.abortPendingDelays();
        this.isUpdating = false;
        this.isSignalActive = false;
        this.setStunned(false);

        this.signalCooldownTimer?.remove?.(false);
        this.signalCooldownTimer = null;
        this.isSignalOnCooldown = false;

        if (this.codeTimer) {
            this.codeTimer.remove();
            this.codeTimer = null;
        }
        this.simTimeMs = 0;
        this.fixedTimers = [];
        this.playerUpdateFn = null;
        this.playerSignalFn = null;
    }

    hasSignal(): boolean {
        return this.playerSignalFn !== null;
    }

    isSleeping(): boolean {
        return this.activeSleepCount > 0;
    }

    isStunned(): boolean {
        return this.isStunnedState;
    }

    isRunning(): boolean {
        return (
            this.playerUpdateFn !== null ||
            this.playerSignalFn !== null ||
            this.isUpdating ||
            this.isSignalActive
        );
    }
}
