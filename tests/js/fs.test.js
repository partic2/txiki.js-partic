// File system API (tjs.open / readFile / stat / readDir / makeDir / rename /
// copyFile / remove / statFs). Every case works inside its own directory under
// tjs.tmpDir and removes it afterwards.

import { decode } from './testlib.js';

const enc = new TextEncoder();

function tempDirPath(tag) {
    return `${tjs.tmpDir}/txiki-tests-${tjs.pid}-${Date.now()}-${Math.floor(Math.random() * 1e6)}-${tag}`;
}

export default async function (t) {
    await t.test('makeDir creates a nested tree', async () => {
        const dir = tempDirPath('mkdir');
        try {
            await tjs.makeDir(`${dir}/a/b`, { recursive: true });
            t.eq((await tjs.stat(`${dir}/a/b`)).isDirectory, true);
            t.eq((await tjs.stat(`${dir}/a`)).isDirectory, true);
            // A second recursive call over an existing tree must stay quiet.
            await tjs.makeDir(`${dir}/a/b`, { recursive: true });
        } finally {
            await tjs.remove(dir);
        }
    });

    await t.test('write and read a file', async () => {
        const dir = tempDirPath('rw');
        const file = `${dir}/a.txt`;
        await tjs.makeDir(dir);
        try {
            const fh = await tjs.open(file, 'w');
            t.eq(await fh.write(enc.encode('hello')), 5, 'write must report the byte count');
            t.eq(await fh.write(enc.encode(' world')), 6);
            fh.close();

            const data = await tjs.readFile(file);
            t.ok(data instanceof ArrayBuffer || ArrayBuffer.isView(data),
                `readFile must return bytes, got ${data && data.constructor && data.constructor.name}`);
            t.eq(decode(data), 'hello world');

            const st = await tjs.stat(file);
            t.eq(st.isFile, true);
            t.eq(st.isDirectory, false);
            t.eq(st.size, 11);
        } finally {
            await tjs.remove(dir);
        }
    });

    await t.test('readDir lists the entries', async () => {
        const dir = tempDirPath('readdir');
        await tjs.makeDir(dir);
        try {
            for (const name of ['one.txt', 'two.txt']) {
                const fh = await tjs.open(`${dir}/${name}`, 'w');
                await fh.write(enc.encode('x'));
                fh.close();
            }
            await tjs.makeDir(`${dir}/sub`);

            const names = [];
            for await (const entry of await tjs.readDir(dir)) {
                names.push(entry.name);
            }
            names.sort();
            t.eq(names.join(','), 'one.txt,sub,two.txt');
        } finally {
            await tjs.remove(dir);
        }
    });

    await t.test('rename and copyFile move the data', async () => {
        const dir = tempDirPath('rename');
        await tjs.makeDir(dir);
        try {
            const fh = await tjs.open(`${dir}/a.txt`, 'w');
            await fh.write(enc.encode('payload'));
            fh.close();

            await tjs.rename(`${dir}/a.txt`, `${dir}/b.txt`);
            await tjs.copyFile(`${dir}/b.txt`, `${dir}/c.txt`);

            t.eq(decode(await tjs.readFile(`${dir}/b.txt`)), 'payload');
            t.eq(decode(await tjs.readFile(`${dir}/c.txt`)), 'payload');
            await t.throws(() => tjs.stat(`${dir}/a.txt`), /ENOENT/);

            const real = await tjs.realPath(`${dir}/b.txt`);
            t.ok(real.length > 0 && real.indexOf('b.txt') >= 0, `realPath: ${real}`);
        } finally {
            await tjs.remove(dir);
        }
    });

    await t.test('unlink and remove delete files and trees', async () => {
        const dir = tempDirPath('remove');
        await tjs.makeDir(`${dir}/deep/er`, { recursive: true });
        try {
            const fh = await tjs.open(`${dir}/deep/er/x.txt`, 'w');
            await fh.write(enc.encode('x'));
            fh.close();

            await tjs.remove(`${dir}/deep/er/x.txt`);
            await t.throws(() => tjs.stat(`${dir}/deep/er/x.txt`), /ENOENT/);

            // remove is recursive and swallows ENOENT, like rimraf.
            await tjs.remove(`${dir}/deep`);
            await tjs.remove(`${dir}/does-not-exist`);
            t.eq((await tjs.stat(dir)).isDirectory, true);
        } finally {
            await tjs.remove(dir);
        }
    });

    await t.test('append mode keeps the previous content', async () => {
        const dir = tempDirPath('append');
        await tjs.makeDir(dir);
        try {
            let fh = await tjs.open(`${dir}/log.txt`, 'w');
            await fh.write(enc.encode('one\n'));
            fh.close();
            fh = await tjs.open(`${dir}/log.txt`, 'a');
            await fh.write(enc.encode('two\n'));
            fh.close();
            t.eq(decode(await tjs.readFile(`${dir}/log.txt`)), 'one\ntwo\n');
        } finally {
            await tjs.remove(dir);
        }
    });

    await t.test('missing paths fail with an error code', async () => {
        const dir = tempDirPath('missing');
        await tjs.makeDir(dir);
        try {
            const err = await t.throws(() => tjs.stat(`${dir}/nope.txt`), /ENOENT/);
            t.eq(err.code, 'ENOENT');
            await t.throws(() => tjs.open(`${dir}/nope.txt`, 'r'), /ENOENT/);
        } finally {
            await tjs.remove(dir);
        }
    });

    await t.test('statFs describes the volume', async () => {
        const st = await tjs.statFs(tjs.tmpDir);
        t.ok(st !== null && typeof st === 'object', 'statFs must return an object');
        const fields = Object.keys(st);
        for (const name of ['type', 'bsize', 'blocks', 'bfree', 'bavail', 'files', 'ffree']) {
            t.eq(typeof st[name], 'number', `statFs.${name} must be a number`);
        }
        t.ok(fields.length >= 7, `statFs fields: ${fields.join(',')}`);
    });
}
