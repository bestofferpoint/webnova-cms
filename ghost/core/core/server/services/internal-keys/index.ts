import {memoizeByKey} from '../../lib/memoize-by-key';

/**
 * Slug identifying an internal integration whose API key is consumed
 * in-process by Ghost itself.
 */
export type InternalIntegrationSlug = 'ghost-scheduler' | 'ghost-internal-frontend';

export type InternalApiKey = {
    id: string;
    secret: string;
};

// models/index.js is the Bookshelf model registry — a JS module without
// TypeScript declarations. Use a typed require so we can call the model
// method without polluting the file with `any`.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const models = require('../../models') as {
    Integration: {
        // eslint-disable-next-line no-unused-vars
        getApiKeyBySlug(slug: string): Promise<InternalApiKey>;
    };
};

/**
 * Returns the API key for an internal integration. The first lookup per slug
 * hits the DB; subsequent lookups return the cached secret. After rotating
 * the underlying api_keys row, call `get.invalidate(slug)` (or
 * `get.invalidateAll()`) so the next read fetches the new secret.
 */
export const get = memoizeByKey<InternalIntegrationSlug, InternalApiKey>(
    slug => models.Integration.getApiKeyBySlug(slug)
);

export const {invalidate, invalidateAll} = get;
