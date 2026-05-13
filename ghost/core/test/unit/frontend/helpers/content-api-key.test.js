const assert = require('node:assert/strict');
const sinon = require('sinon');
const {assertExists} = require('../../../utils/assertions');
const models = require('../../../../core/server/models');
const internalKeys = require('../../../../core/server/services/internal-keys');

// Stuff we are testing
const content_api_key = require('../../../../core/frontend/helpers/content_api_key');

describe('{{content_api_key}} helper', function () {
    beforeEach(function () {
        internalKeys.invalidateAll();
        sinon.stub(models.Integration, 'getApiKeyBySlug').resolves({id: 'k', secret: 'xyz'});
    });

    afterEach(function () {
        sinon.restore();
    });

    it('returns the content API key', async function () {
        const result = await content_api_key();
        assertExists(result);
        assert.equal(String(result), 'xyz');
    });
});
