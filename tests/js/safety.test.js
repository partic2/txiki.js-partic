// Regression tests for the native argument validation that used to crash the
// process: a bad argument must raise a JS exception (or return a falsey value),
// never dereference or index out of bounds.

export default async function (t) {
    const core = globalThis[Symbol.for('tjs.internal.core')];

    await t.test('mbedtls_sha1 rejects a non buffer argument', async () => {
        await t.throws(() => core.mbedtls_sha1(123), TypeError);
        const digest = core.mbedtls_sha1(new TextEncoder().encode('abc'));
        t.eq(digest.byteLength, 20);
    });

    await t.test('the websocket xor helper refuses an empty mask', async () => {
        // A zero length mask used to be a division by zero in mask[i % maskLen].
        t.eq(core.__tjs_ws_fastXor(new Uint8Array(0), new Uint8Array(4)), false);
        const payload = new Uint8Array([1, 2, 3, 4]);
        t.eq(core.__tjs_ws_fastXor(new Uint8Array([0xff]), payload), true);
        t.eqBytes(payload, [0xfe, 0xfd, 0xfc, 0xfb]);
    });

    await t.test('base64ToBuffer rejects a non buffer argument', async () => {
        await t.throws(() => tjs.engine.base64ToBuffer('AQID'), TypeError);
    });

    await t.test('spawn rejects an env value that cannot be converted', async () => {
        // A Symbol value made JS_ToCString return null, which used to crash in
        // strlen before the argument was validated.
        await t.throws(() => tjs.spawn('cmd.exe', { env: { FOO: Symbol('x') } }), TypeError);
    });
}
