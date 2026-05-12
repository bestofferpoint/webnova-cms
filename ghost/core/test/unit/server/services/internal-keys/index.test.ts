import assert from 'node:assert/strict';
import sinon from 'sinon';

import * as internalKeys from '../../../../../core/server/services/internal-keys';

const models = require('../../../../../core/server/models') as {
    Integration: {
        // eslint-disable-next-line no-unused-vars
        getApiKeyBySlug(slug: string): Promise<{id: string; secret: string}>;
    };
};

describe('internal-keys', function () {
    beforeEach(function () {
        // The repository's cache is module-level state. Reset between tests.
        internalKeys.invalidateAll();
    });

    afterEach(function () {
        sinon.restore();
    });

    it('returns the {id, secret} DTO from the model on first call', async function () {
        const stub = sinon.stub(models.Integration, 'getApiKeyBySlug')
            .resolves({id: 'key-id', secret: 'aaaa'});

        const result = await internalKeys.get('ghost-scheduler');

        assert.deepEqual(result, {id: 'key-id', secret: 'aaaa'});
        sinon.assert.calledOnceWithExactly(stub, 'ghost-scheduler');
    });

    it('caches per-slug — repeated calls hit the model exactly once', async function () {
        const stub = sinon.stub(models.Integration, 'getApiKeyBySlug')
            .resolves({id: 'key-id', secret: 'aaaa'});

        await internalKeys.get('ghost-scheduler');
        await internalKeys.get('ghost-scheduler');
        await internalKeys.get('ghost-scheduler');

        sinon.assert.calledOnce(stub);
    });

    it('caches each slug independently', async function () {
        const stub = sinon.stub(models.Integration, 'getApiKeyBySlug');
        stub.withArgs('ghost-scheduler').resolves({id: 'sched', secret: 'aaaa'});
        stub.withArgs('ghost-internal-frontend').resolves({id: 'front', secret: 'bbbb'});

        const sched = await internalKeys.get('ghost-scheduler');
        const front = await internalKeys.get('ghost-internal-frontend');

        assert.equal(sched.id, 'sched');
        assert.equal(front.id, 'front');
        sinon.assert.calledTwice(stub);
    });

    it('invalidate(slug) clears one entry; the other stays cached', async function () {
        const stub = sinon.stub(models.Integration, 'getApiKeyBySlug');
        stub.withArgs('ghost-scheduler').resolves({id: 'sched', secret: 'aaaa'});
        stub.withArgs('ghost-internal-frontend').resolves({id: 'front', secret: 'bbbb'});

        await internalKeys.get('ghost-scheduler');
        await internalKeys.get('ghost-internal-frontend');
        sinon.assert.calledTwice(stub);

        internalKeys.invalidate('ghost-scheduler');

        await internalKeys.get('ghost-scheduler'); // refetches
        await internalKeys.get('ghost-internal-frontend'); // still cached
        sinon.assert.calledThrice(stub);
    });

    it('invalidateAll() clears every entry', async function () {
        const stub = sinon.stub(models.Integration, 'getApiKeyBySlug');
        stub.withArgs('ghost-scheduler').resolves({id: 'sched', secret: 'aaaa'});
        stub.withArgs('ghost-internal-frontend').resolves({id: 'front', secret: 'bbbb'});

        await internalKeys.get('ghost-scheduler');
        await internalKeys.get('ghost-internal-frontend');

        internalKeys.invalidateAll();

        await internalKeys.get('ghost-scheduler');
        await internalKeys.get('ghost-internal-frontend');
        assert.equal(stub.callCount, 4);
    });

    it('propagates model errors and does not cache them', async function () {
        const stub = sinon.stub(models.Integration, 'getApiKeyBySlug');
        stub.onFirstCall().rejects(new Error('db down'));
        stub.onSecondCall().resolves({id: 'k', secret: 'aaaa'});

        await assert.rejects(internalKeys.get('ghost-scheduler'), /db down/);
        const result = await internalKeys.get('ghost-scheduler');

        assert.deepEqual(result, {id: 'k', secret: 'aaaa'});
        sinon.assert.calledTwice(stub);
    });
});
