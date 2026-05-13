import assert from 'node:assert/strict';
import {memoizeByKey} from '../../../../core/server/lib/memoize-by-key';

describe('memoizeByKey', function () {
    it('returns the same cached value across repeated calls with the same key', async function () {
        let callCount = 0;
        const fn = memoizeByKey<string, string>(async (key) => {
            callCount += 1;
            return `value-for-${key}`;
        });

        const first = await fn('a');
        const second = await fn('a');

        assert.equal(first, 'value-for-a');
        assert.equal(second, 'value-for-a');
        assert.equal(callCount, 1);
    });

    it('caches each key independently', async function () {
        let callCount = 0;
        const fn = memoizeByKey<string, string>(async (key) => {
            callCount += 1;
            return `value-for-${key}`;
        });

        const a = await fn('a');
        const b = await fn('b');

        assert.equal(a, 'value-for-a');
        assert.equal(b, 'value-for-b');
        assert.equal(callCount, 2);
    });

    it('dedupes concurrent in-flight calls for the same key', async function () {
        let callCount = 0;
        const fn = memoizeByKey<string, string>(async (key) => {
            callCount += 1;
            await new Promise((resolve) => {
                setTimeout(resolve, 10);
            });
            return `value-for-${key}`;
        });

        const results = await Promise.all([fn('a'), fn('a'), fn('a'), fn('a')]);

        assert.deepEqual(results, ['value-for-a', 'value-for-a', 'value-for-a', 'value-for-a']);
        assert.equal(callCount, 1);
    });

    it('invalidate(key) clears one entry, leaving the rest cached', async function () {
        let callCount = 0;
        const fn = memoizeByKey<string, string>(async (key) => {
            callCount += 1;
            return `v${callCount}-${key}`;
        });

        await fn('a');
        await fn('b');
        assert.equal(callCount, 2);

        fn.invalidate('a');

        await fn('a'); // refetches → callCount 3
        await fn('b'); // still cached → no change
        assert.equal(callCount, 3);
    });

    it('invalidateAll() clears every entry', async function () {
        let callCount = 0;
        const fn = memoizeByKey<string, string>(async (key) => {
            callCount += 1;
            return `value-${key}`;
        });

        await fn('a');
        await fn('b');
        assert.equal(callCount, 2);

        fn.invalidateAll();

        await fn('a');
        await fn('b');
        assert.equal(callCount, 4);
    });

    it('does not cache rejected promises; next call retries', async function () {
        let callCount = 0;
        const fn = memoizeByKey<string, string>(async () => {
            callCount += 1;
            if (callCount === 1) {
                throw new Error('first call fails');
            }
            return 'success';
        });

        await assert.rejects(fn('a'), /first call fails/);
        const result = await fn('a');

        assert.equal(result, 'success');
        assert.equal(callCount, 2);
    });
});
