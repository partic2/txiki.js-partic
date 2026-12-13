// Timers and microtasks as installed by the runtime: ordering, cancellation and
// repetition.

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

export default async function (t) {
    await t.test('timers fire in delay order', async () => {
        const order = [];
        await new Promise((resolve) => {
            setTimeout(() => { order.push(10); }, 10);
            setTimeout(() => { order.push(0); }, 0);
            setTimeout(() => { order.push(5); resolve(); }, 5);
        });
        await sleep(20);
        t.eq(order.join(','), '0,5,10');
    });

    await t.test('clearTimeout prevents the callback', async () => {
        let fired = false;
        const timer = setTimeout(() => { fired = true; }, 10);
        clearTimeout(timer);
        await sleep(40);
        t.eq(fired, false);
    });

    await t.test('a microtask runs before a zero delay timer', async () => {
        const order = [];
        await new Promise((resolve) => {
            setTimeout(() => { order.push('timer'); resolve(); }, 0);
            queueMicrotask(() => { order.push('micro'); });
        });
        t.eq(order.join(','), 'micro,timer');
    });

    await t.test('setInterval repeats until cleared', async () => {
        let count = 0;
        await new Promise((resolve) => {
            const timer = setInterval(() => {
                count++;
                if (count === 3) {
                    clearInterval(timer);
                    resolve();
                }
            }, 5);
        });
        t.eq(count, 3);
        await sleep(30);
        t.eq(count, 3, 'the interval must stop after clearInterval');
    });

    await t.test('timer handles are usable as arguments', async () => {
        let fired = false;
        const timer = setTimeout(() => { fired = true; }, 100);
        t.ok(timer !== undefined && timer !== null, 'setTimeout must return a handle');
        clearTimeout(timer);
        await sleep(20);
        t.eq(fired, false);
    });

    await t.test('performance.now is monotonic', async () => {
        const a = performance.now();
        await sleep(5);
        const b = performance.now();
        t.ok(b >= a, `performance.now went backwards: ${a} -> ${b}`);
        t.ok(typeof Date.now() === 'number');
    });
}
