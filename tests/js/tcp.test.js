// TCP support (tjs.listen / tjs.connect over the core TCP handle): a loopback
// round trip in both directions, the address accessors, the async iterator and
// the refusal path.

import { decode } from './testlib.js';

const enc = new TextEncoder();

export default async function (t) {
    await t.test('a loopback connection carries data both ways', async () => {
        const listener = await tjs.listen('tcp', '127.0.0.1', 0);
        const port = listener.localAddress.port;
        t.ok(port > 0, `the listener picked port ${port}`);
        const client = await tjs.connect('tcp', '127.0.0.1', port);
        const server = await listener.accept();
        try {
            const buf = new Uint8Array(64);

            // client -> server
            await client.write(enc.encode('ping'));
            let n = await server.read(buf);
            t.eq(n, 4, 'the server read length');
            t.eq(decode(buf.subarray(0, n)), 'ping');

            // server -> client
            await server.write(enc.encode('pong'));
            n = await client.read(buf);
            t.eq(n, 4, 'the client read length');
            t.eq(decode(buf.subarray(0, n)), 'pong');

            // addresses
            t.eq(client.remoteAddress.port, port);
            t.eq(server.localAddress.port, port);
            t.eq(client.localAddress.ip, '127.0.0.1');
        } finally {
            client.close();
            server.close();
            listener.close();
        }
    });

    await t.test('the listener is an async iterator of connections', async () => {
        const listener = await tjs.listen('tcp', '127.0.0.1', 0);
        const port = listener.localAddress.port;
        const client = await tjs.connect('tcp', '127.0.0.1', port);
        try {
            const iterator = listener[Symbol.asyncIterator]();
            const first = await iterator.next();
            t.eq(first.done, false, 'the iterator must yield the pending connection');
            t.ok(first.value !== undefined && first.value !== null, 'the iterator yielded nothing');
            first.value.close();
        } finally {
            client.close();
            listener.close();
        }
    });

    await t.test('connecting to a closed port is refused', async () => {
        const listener = await tjs.listen('tcp', '127.0.0.1', 0);
        const port = listener.localAddress.port;
        listener.close();
        await t.throws(() => tjs.connect('tcp', '127.0.0.1', port), /ECONNREFUSED|refused/i);
    });

    await t.test('close rejects a pending accept', async () => {
        const listener = await tjs.listen('tcp', '127.0.0.1', 0);
        const pending = listener.accept();
        listener.close();
        await t.throws(() => pending, /closed/);
    });
}
