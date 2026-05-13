type MemoizedByKey<K, V> = {
    (key: K): Promise<V>;
    invalidate(key: K): void;
    invalidateAll(): void;
};

/**
 * Wraps an async, single-argument function with per-key caching. Subsequent
 * calls with the same key return the cached Promise. Concurrent calls before
 * the first result resolves share that Promise.
 *
 * Errors are not cached — a rejection removes the entry so the next call
 * retries the underlying function.
 */
export function memoizeByKey<K, V>(fn: (key: K) => Promise<V>): MemoizedByKey<K, V> {
    const cache = new Map<K, Promise<V>>();

    const call = (key: K): Promise<V> => {
        if (!cache.has(key)) {
            cache.set(key, fn(key).catch((err: unknown) => {
                cache.delete(key);
                throw err;
            }));
        }
        return cache.get(key)!;
    };

    return Object.assign(call, {
        invalidate: (key: K): void => {
            cache.delete(key);
        },
        invalidateAll: (): void => {
            cache.clear();
        }
    });
}
