const moment = require('moment');
const errors = require('@tryghost/errors');

const urlUtils = require('../../../shared/url-utils');
const {getSignedAdminToken} = require('../../adapters/scheduling/utils');
const internalKeys = require('../internal-keys');

const SCHEDULED_RESOURCES = ['post', 'page'];

/**
 * Build the scheduler adapter's job spec for a single scheduled resource.
 * When `key` is omitted the current scheduler key is fetched from the
 * internal-keys cache; pass an explicit `key` to sign with a specific
 * secret (used during rotation to reconstruct URLs signed under the
 * pre-rotation key so they can be unscheduled).
 *
 * @param {object} options
 * @param {string} options.apiUrl
 * @param {string} options.resourceType  - 'post' | 'page'
 * @param {object} options.model         - Bookshelf model with .get / .previous
 * @param {import('../internal-keys').InternalApiKey} [options.key] - override signing key
 * @param {string} [event]               - 'unscheduled' to read previous published_at
 * @returns {Promise<{time: number, url: string, extra: {httpMethod: string, oldTime: number | null}}>}
 */
async function buildJob({apiUrl, resourceType, model, key}, event = '') {
    const resource = `${resourceType}s`;
    const publishedAt = (event === 'unscheduled') ? model.previous('published_at') : model.get('published_at');
    const signingKey = key ?? await internalKeys.get('ghost-scheduler');
    const signedAdminToken = getSignedAdminToken({publishedAt, apiUrl, key: signingKey});
    const url = `${urlUtils.urlJoin(apiUrl, 'schedules', resource, model.get('id'))}/?token=${signedAdminToken}`;

    return {
        // The scheduler expects a unix timestamp.
        time: moment(publishedAt).valueOf(),
        url,
        extra: {
            httpMethod: 'PUT',
            oldTime: model.previous('published_at') ? moment(model.previous('published_at')).valueOf() : null
        }
    };
}

/**
 * Wires the scheduling adapter to event-driven post/page scheduling. The
 * constructor is synchronous; `preScheduled` job specs must be resolved by
 * the caller and passed in.
 */
class PostSchedulerService {
    constructor({apiUrl, adapter, events, preScheduled = []} = {}) {
        if (!apiUrl) {
            throw new errors.IncorrectUsageError({message: 'post-scheduling: no apiUrl was provided'});
        }

        for (const item of preScheduled) {
            adapter.unschedule(item.unscheduleJob, {bootstrap: true});
            adapter.schedule(item.scheduleJob);
        }

        adapter.run();

        for (const resource of SCHEDULED_RESOURCES) {
            events.on(`${resource}.scheduled`, async (model) => {
                adapter.schedule(await buildJob({apiUrl, resourceType: resource, model}));
            });

            /**
             * Reschedule = unschedule (with token matching the old schedule) + schedule (with a fresh token).
             * The adapter keys items by URL, so the unschedule token must reproduce the original URL.
             */
            events.on(`${resource}.rescheduled`, async (model) => {
                adapter.unschedule(await buildJob({apiUrl, resourceType: resource, model}, 'unscheduled'));
                adapter.schedule(await buildJob({apiUrl, resourceType: resource, model}));
            });

            events.on(`${resource}.unscheduled`, async (model) => {
                adapter.unschedule(await buildJob({apiUrl, resourceType: resource, model}, 'unscheduled'));
            });
        }
    }
}

module.exports = PostSchedulerService;
module.exports.buildJob = buildJob;
module.exports.SCHEDULED_RESOURCES = SCHEDULED_RESOURCES;
