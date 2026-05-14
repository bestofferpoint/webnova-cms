import tpl from '@tryghost/tpl';
import * as errors from '@tryghost/errors';

import {FileStore} from './file-store';
import {GCSStore} from './gcs-store';
import type {RedirectsStore} from './types';

const messages = {
    missingGcsConfig: 'Redirects GCS store requires `{key}` to be set in config.',
    unknownStore: 'Unknown redirects store `{name}`. Expected `file` or `gcs`.'
};

interface GcsConfig {
    bucket?: string;
    region?: string;
    endpoint?: string;
    forcePathStyle?: boolean;
    key?: string;
    accessKeyId?: string;
    secretAccessKey?: string;
    sessionToken?: string;
}

interface ConfigLike {
    get: (key: string) => unknown;
    getContentPath: (type: string) => string;
}

export function makeStore(config: ConfigLike): RedirectsStore {
    const active = (config.get('storage:redirects:active') as string | undefined) ?? 'file';

    switch (active) {
    case 'file':
        return new FileStore({basePath: config.getContentPath('data')});
    case 'gcs': {
        const gcsConfig = (config.get('storage:redirects:gcs') as GcsConfig | undefined) || {};
        if (!gcsConfig.bucket) {
            throw new errors.IncorrectUsageError({
                message: tpl(messages.missingGcsConfig, {key: 'storage:redirects:gcs:bucket'})
            });
        }
        return new GCSStore({
            bucket: gcsConfig.bucket,
            key: gcsConfig.key,
            region: gcsConfig.region,
            endpoint: gcsConfig.endpoint,
            forcePathStyle: gcsConfig.forcePathStyle,
            accessKeyId: gcsConfig.accessKeyId,
            secretAccessKey: gcsConfig.secretAccessKey,
            sessionToken: gcsConfig.sessionToken
        });
    }
    default:
        throw new errors.IncorrectUsageError({
            message: tpl(messages.unknownStore, {name: active})
        });
    }
}
