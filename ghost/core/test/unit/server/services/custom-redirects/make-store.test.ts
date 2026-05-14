import assert from 'node:assert/strict';

import {makeStore} from '../../../../../core/server/services/custom-redirects/make-store';
import {FileStore} from '../../../../../core/server/services/custom-redirects/file-store';
import {GCSStore} from '../../../../../core/server/services/custom-redirects/gcs-store';

type ConfigMap = Record<string, unknown>;

const makeFakeConfig = (values: ConfigMap = {}) => ({
    get: (key: string) => values[key],
    getContentPath: (type: string) => `/tmp/ghost-${type}`
});

describe('UNIT: makeStore', function () {
    it('returns a FileStore when no storage config is set', function () {
        const store = makeStore(makeFakeConfig());
        assert.ok(store instanceof FileStore);
    });

    it('returns a FileStore when storage:redirects:active is "file"', function () {
        const store = makeStore(makeFakeConfig({
            'storage:redirects:active': 'file'
        }));
        assert.ok(store instanceof FileStore);
    });

    it('returns a GCSStore when storage:redirects:active is "gcs"', function () {
        const store = makeStore(makeFakeConfig({
            'storage:redirects:active': 'gcs',
            'storage:redirects:gcs': {
                bucket: 'redirects-bucket',
                region: 'us-east-1'
            }
        }));
        assert.ok(store instanceof GCSStore);
    });

    it('throws when GCS is selected but bucket is missing', function () {
        assert.throws(
            () => makeStore(makeFakeConfig({
                'storage:redirects:active': 'gcs'
            })),
            {errorType: 'IncorrectUsageError', message: /storage:redirects:gcs:bucket/}
        );
    });

    it('throws when storage:redirects:active is an unknown value', function () {
        assert.throws(
            () => makeStore(makeFakeConfig({
                'storage:redirects:active': 'something-weird'
            })),
            {errorType: 'IncorrectUsageError', message: /something-weird/}
        );
    });
});
