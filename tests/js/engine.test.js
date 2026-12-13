// Engine level API of the runtime: version info, bytecode compile/serialize,
// base64 and UTF-8 helpers, GC control and the ArrayBuffer utilities.

export default async function (t) {
    const core = globalThis[Symbol.for('tjs.internal.core')];

    await t.test('version, platform and process identity are reported', () => {
        t.ok(/^\d+\.\d+\.\d+/.test(tjs.version), `unexpected version: ${tjs.version}`);
        t.eq(core.version, tjs.version, 'core.version and tjs.version must agree');
        t.ok(typeof core.platform === 'string' && core.platform.length > 0, 'platform is empty');
        t.ok(Array.isArray(tjs.args), 'tjs.args must be an array');
        t.ok(typeof tjs.exePath === 'string' && tjs.exePath.length > 0, 'exePath is empty');
        t.ok(typeof tjs.cwd === 'string' && tjs.cwd.length > 0, 'cwd is empty');
        t.ok(tjs.pid > 0, `pid: ${tjs.pid}`);
        t.ok(tjs.ppid > 0, `ppid: ${tjs.ppid}`);
        t.eq(core.isWorker, false, 'the main runtime must not report itself as a worker');
    });

    await t.test('the engine does not provide workers', () => {
        // Additional runtimes are created by pxseedloader
        // (pxprpc_txikijs.NewRuntime) over the runtime bridge pipe, so the
        // engine itself only ever runs one VM and installs no Worker.
        t.eq(typeof globalThis.Worker, 'undefined', 'Worker must not be installed');
        t.eq(core.isWorker, false);
        // The compression polyfill falls back to its synchronous path when no
        // worker is available, so CompressionStream must still construct.
        const stream = new CompressionStream('gzip');
        t.ok(stream !== undefined && stream !== null, 'CompressionStream must still construct');
    });

    await t.test('engine.versions lists the embedded libraries', () => {
        const versions = tjs.engine.versions;
        t.ok(versions !== null && typeof versions === 'object', 'versions must be an object');
        const keys = Object.keys(versions);
        t.ok(keys.length > 0, 'versions is empty');
        for (const k of keys) {
            t.eq(typeof versions[k], 'string', `versions.${k} must be a string`);
        }
        t.ok(Object.isFrozen(versions), 'versions must be frozen');
    });

    await t.test('compile and evalBytecode run a module', () => {
        // compile takes the source as bytes plus the module name, and returns a
        // compiled module value (still to be evaluated).
        const source = new TextEncoder().encode('globalThis.__compiled = 6 * 7;');
        const compiled = tjs.engine.compile(source, 'compiled-test.js');
        t.ok(compiled !== undefined && compiled !== null, 'compile returned nothing');
        delete globalThis.__compiled;
        tjs.engine.evalBytecode(compiled);
        t.eq(globalThis.__compiled, 42, 'the compiled module body must have run');
        delete globalThis.__compiled;
    });

    await t.test('serialize and deserialize round trip a value', async () => {
        const value = { a: 1, b: [2, 3], c: 'x', d: null };
        const buffer = tjs.engine.serialize(value);
        t.ok(ArrayBuffer.isView(buffer), `serialize must return a byte view, got ${buffer}`);
        t.ok(buffer.byteLength > 0, 'the serialized buffer is empty');
        const back = tjs.engine.deserialize(buffer);
        t.eq(JSON.stringify(back), JSON.stringify(value));
        // Functions closed over a module scope are not serializable; that limit
        // is what makes worker messages value only.
        const local = 1;
        await t.throws(() => tjs.engine.serialize(() => local), /unsupported object class/);
    });

    await t.test('base64 helpers round trip binary data', () => {
        const enc = new TextEncoder();
        const dec = new TextDecoder();
        // Both helpers work on bytes: the encoded form is ASCII in a Uint8Array.
        t.eq(dec.decode(tjs.engine.bufferToBase64(new Uint8Array([1, 2, 3]))), 'AQID');
        t.eqBytes(tjs.engine.base64ToBuffer(enc.encode('AQID')), [1, 2, 3]);
        t.eq(dec.decode(tjs.engine.bufferToBase64(new Uint8Array(0))), '');
        t.eq(tjs.engine.base64ToBuffer(enc.encode('')).byteLength, 0);
    });

    await t.test('utf8 helpers round trip strings', () => {
        const text = 'héllo wörld ✓';
        const buffer = tjs.engine.newUtf8BufferFromString(text);
        t.eq(tjs.engine.newStringFromUtf8Buffer(buffer), text);
    });

    await t.test('gc controls are exposed and runnable', () => {
        const gc = tjs.engine.gc;
        t.eq(typeof gc.run, 'function');
        gc.run();
        t.eq(typeof gc.threshold, 'number');
        t.eq(typeof gc.enabled, 'boolean');
    });

    await t.test('ArrayBuffer utilities detect and detach buffers', () => {
        t.eq(core.isArrayBuffer(new ArrayBuffer(8)), true);
        t.eq(core.isArrayBuffer(new Uint8Array(8)), false);
        t.eq(core.isArrayBuffer('nope'), false);
        const buffer = new ArrayBuffer(8);
        core.detachArrayBuffer(buffer);
        t.eq(buffer.byteLength, 0, 'the buffer should be detached');
    });

    await t.test('randomUUID returns a v4 uuid', () => {
        const id = core.randomUUID();
        t.ok(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(id), `unexpected uuid: ${id}`);
        t.notEq(core.randomUUID(), id);
    });
}
