// Entry point for the txiki.js runtime tests.
//
//   tjsrun --data <release>/data <repo>/deps/txiki.js/tests/js/run-all.js
//
// Exit code: 0 when every case passed, 1 otherwise, 3 on the watchdog.

import { createSuite } from './testlib.js';

const testFiles = [
    './engine.test.js',
    './fs.test.js',
    './tcp.test.js',
    './timers.test.js',
    './safety.test.js'
];

const TIMEOUT_MS = 180000;
const suites = [];

const watchdog = setTimeout(() => {
    console.error(`\nTIMEOUT: the run did not finish in ${TIMEOUT_MS}ms.`);
    tjs.exit(3);
}, TIMEOUT_MS);

addEventListener('unhandledrejection', (ev) => {
    console.error('unhandled rejection:', ev.reason);
    ev.preventDefault();
    tjs.exit(1);
});

async function main() {
    const core = globalThis[Symbol.for('tjs.internal.core')];
    console.log(`txiki.js ${tjs.version} on ${core.platform} (pid ${tjs.pid})`);

    for (const file of testFiles) {
        const suite = createSuite(file);
        suites.push(suite);
        try {
            const mod = await import(file);
            await mod.default(suite);
        } catch (err) {
            suite.total++;
            suite.failed++;
            suite.failures.push({ name: `import ${file}`, err });
            console.error(`  FAIL cannot import ${file}`);
            console.error(`       ${err !== null && err !== undefined && err.stack !== undefined ? err.stack : err}`);
        }
    }

    let total = 0;
    let passed = 0;
    let failed = 0;
    for (const s of suites) {
        total += s.total;
        passed += s.passed;
        failed += s.failed;
    }

    console.log(`\n${passed}/${total} cases passed${failed === 0 ? '' : `, ${failed} failed`}`);
    for (const s of suites) {
        if (s.failed === 0) continue;
        console.error(`\n${s.fileName}`);
        for (const f of s.failures) {
            console.error(`  ${f.name}: ${f.err !== null && f.err !== undefined && f.err.message !== undefined ? f.err.message : f.err}`);
        }
    }

    clearTimeout(watchdog);
    tjs.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
    console.error('runner crashed:', err !== null && err !== undefined && err.stack !== undefined ? err.stack : err);
    tjs.exit(1);
});
