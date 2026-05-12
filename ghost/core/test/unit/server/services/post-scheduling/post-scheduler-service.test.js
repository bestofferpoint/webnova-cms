const assert = require('node:assert/strict');
const errors = require('@tryghost/errors');
const sinon = require('sinon');
const moment = require('moment');
const testUtils = require('../../../../utils');
const models = require('../../../../../core/server/models');
const events = require('../../../../../core/server/lib/common/events');
const schedulingUtils = require('../../../../../core/server/adapters/scheduling/utils');
const SchedulingDefault = require('../../../../../core/server/adapters/scheduling/scheduling-default');
const urlUtils = require('../../../../../core/shared/url-utils');
const PostSchedulerService = require('../../../../../core/server/services/post-scheduling/post-scheduler-service');
const {buildJob} = PostSchedulerService;
const internalKeys = require('../../../../../core/server/services/internal-keys');
const nock = require('nock');

describe('Post Scheduler Service', function () {
    let adapter;

    beforeEach(function () {
        adapter = new SchedulingDefault();

        sinon.stub(schedulingUtils, 'createAdapter').returns(Promise.resolve(adapter));
        sinon.spy(adapter, 'schedule');
        sinon.spy(adapter, 'unschedule');

        // Each test starts with a known scheduler key; reset module cache between
        sinon.stub(models.Integration, 'getApiKeyBySlug')
            .resolves({id: 'integrationUniqueId', secret: 'aaaa'});
        internalKeys.invalidateAll();
    });

    afterEach(function () {
        sinon.restore();
        internalKeys.invalidateAll();
    });

    describe('constructor', function () {
        it('throws when apiUrl is missing', function () {
            assert.throws(
                () => new PostSchedulerService(),
                err => err instanceof errors.IncorrectUsageError
            );
        });

        it('wires event handlers and starts the adapter', async function () {
            const post = models.Post.forge(testUtils.DataGenerator.forKnex.createPost({
                id: 1337,
                mobiledoc: testUtils.DataGenerator.markdownToMobiledoc('something')
            }));
            nock('http://scheduler.local:1111').get(() => true).query(true).reply(200);
            nock('http://scheduler.local:1111').post(() => true).query(true).reply(200);
            nock('http://scheduler.local:1111').put(() => true).query(true).reply(200);

            new PostSchedulerService({
                apiUrl: 'http://scheduler.local:1111/',
                adapter,
                events,
                preScheduled: []
            });

            events.emit('post.scheduled', post);
            await new Promise((resolve) => {
                setTimeout(resolve, 100);
            });

            sinon.assert.calledOnce(adapter.schedule);
            assert.equal(adapter.schedule.args[0][0].time, moment(post.get('published_at')).valueOf());
            assert(adapter.schedule.args[0][0].url.startsWith(
                urlUtils.urlJoin('http://scheduler.local:1111/', 'schedules', 'posts', post.get('id'), '?token=')
            ));
            assert.equal(adapter.schedule.args[0][0].extra.httpMethod, 'PUT');
            assert.equal(adapter.schedule.args[0][0].extra.oldTime, null);
        });

        it('applies preScheduled items to the adapter on construction', async function () {
            const post = models.Post.forge(testUtils.DataGenerator.forKnex.createPost({
                id: 2002,
                mobiledoc: testUtils.DataGenerator.markdownToMobiledoc('something')
            }));
            nock('http://scheduler.local:1111').get(() => true).query(true).reply(200);
            nock('http://scheduler.local:1111').post(() => true).query(true).reply(200);
            nock('http://scheduler.local:1111').put(() => true).query(true).reply(200);

            const apiUrl = 'http://scheduler.local:1111/';
            const scheduleJob = await buildJob({apiUrl, resourceType: 'post', model: post});
            const unscheduleJob = await buildJob({apiUrl, resourceType: 'post', model: post}, 'unscheduled');

            new PostSchedulerService({
                apiUrl,
                adapter,
                events,
                preScheduled: [{unscheduleJob, scheduleJob}]
            });

            sinon.assert.calledOnce(adapter.unschedule);
            sinon.assert.calledOnce(adapter.schedule);
        });
    });

    describe('buildJob', function () {
        it('re-reads the scheduler key on every call so rotation takes effect', async function () {
            const post = models.Post.forge(testUtils.DataGenerator.forKnex.createPost({
                id: 3003,
                mobiledoc: testUtils.DataGenerator.markdownToMobiledoc('something')
            }));

            const stub = models.Integration.getApiKeyBySlug;
            stub.resetBehavior();
            stub.onFirstCall().resolves({id: 'k1', secret: 'aaaa'});
            stub.onSecondCall().resolves({id: 'k1', secret: 'bbbb'});

            const apiUrl = 'http://scheduler.local:1111/';
            const first = await buildJob({apiUrl, resourceType: 'post', model: post});
            internalKeys.invalidate('ghost-scheduler');
            const second = await buildJob({apiUrl, resourceType: 'post', model: post});

            assert.equal(stub.callCount, 2);
            assert.notEqual(first.url, second.url, 'URL signed with the rotated secret must differ');
        });
    });
});
