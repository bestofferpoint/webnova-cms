import assert from 'node:assert/strict';
import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import {S3Client} from '@aws-sdk/client-s3';

import {makeStore} from '../../../../core/server/services/custom-redirects/make-store';
import {
    createTestS3Client,
    createTestBucket,
    emptyTestBucket,
    deleteTestBucket
} from '../../../utils/minio';

type ConfigMap = Record<string, unknown>;

const makeFakeConfig = (values: ConfigMap, basePath: string = '/tmp/ghost-data') => ({
    get: (key: string) => values[key],
    getContentPath: () => basePath
});

const redirects = [
    {from: '/old', to: '/new', permanent: true},
    {from: '/temp', to: '/destination', permanent: false}
];

describe('Integration: makeStore', function () {
    describe('FileStore selection', function () {
        let basePath: string;

        beforeEach(async function () {
            basePath = await fs.mkdtemp(path.join(os.tmpdir(), 'ghost-makestore-'));
        });

        afterEach(async function () {
            await fs.remove(basePath);
        });

        it('round-trips redirects against the filesystem', async function () {
            const store = makeStore(makeFakeConfig({}, basePath));

            await store.replaceAll(redirects);

            assert.deepEqual(await store.getAll(), redirects);
        });
    });

    describe('GCSStore selection', function () {
        let client: S3Client;
        let bucket: string;

        before(async function () {
            client = createTestS3Client();
            bucket = await createTestBucket(client);
        });

        afterEach(async function () {
            await emptyTestBucket(client, bucket);
        });

        after(async function () {
            await deleteTestBucket(client, bucket);
        });

        it('round-trips redirects against MinIO', async function () {
            const store = makeStore(makeFakeConfig({
                'storage:redirects:active': 'gcs',
                'storage:redirects:gcs': {
                    bucket,
                    endpoint: process.env.MINIO_TEST_ENDPOINT || 'http://127.0.0.1:9000',
                    region: process.env.MINIO_TEST_REGION || 'us-east-1',
                    forcePathStyle: true,
                    accessKeyId: process.env.MINIO_TEST_ACCESS_KEY || 'minio-user',
                    secretAccessKey: process.env.MINIO_TEST_SECRET_KEY || 'minio-pass'
                }
            }));

            await store.replaceAll(redirects);

            assert.deepEqual(await store.getAll(), redirects);
        });
    });
});
