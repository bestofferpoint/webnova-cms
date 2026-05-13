const events = require('../../lib/common/events');
const PostSchedulerService = require('./post-scheduler-service');
const {buildJob, SCHEDULED_RESOURCES} = PostSchedulerService;
const {sequence} = require('@tryghost/promise');

const loadScheduledResources = async function () {
    const api = require('../../api').endpoints;
    const results = await sequence(SCHEDULED_RESOURCES.map(resourceType => async () => {
        const result = await api.schedules.getScheduled.query({options: {resource: resourceType}});
        return result[resourceType] || [];
    }));
    return SCHEDULED_RESOURCES.reduce((obj, entry, index) => Object.assign(obj, {[entry]: results[index]}), {});
};

// Populated by `init` so post-boot flows (key rotation) can re-issue
// schedules without threading the adapter through unrelated layers.
let _adapter;
let _apiUrl;

const init = async ({adapter, apiUrl}) => {
    _adapter = adapter;
    _apiUrl = apiUrl;
    const preScheduled = [];
    if (adapter.rescheduleOnBoot) {
        const scheduled = await loadScheduledResources();
        for (const resourceType of Object.keys(scheduled)) {
            for (const model of scheduled[resourceType]) {
                preScheduled.push({
                    unscheduleJob: await buildJob({apiUrl, resourceType, model}, 'unscheduled'),
                    scheduleJob: await buildJob({apiUrl, resourceType, model})
                });
            }
        }
    }
    return new PostSchedulerService({apiUrl, adapter, events, preScheduled});
};

/**
 * Re-issue every queued schedule. The caller passes the *previous* signing
 * key so we can reconstruct each adapter-queued URL to unschedule it; we
 * then resign with the current key from the internal-keys cache.
 *
 * @param {import('../internal-keys').InternalApiKey} previousKey
 */
const rescheduleAll = async (previousKey) => {
    if (!_adapter) {
        return;
    }
    const scheduled = await loadScheduledResources();
    for (const resourceType of Object.keys(scheduled)) {
        for (const model of scheduled[resourceType]) {
            _adapter.unschedule(await buildJob({apiUrl: _apiUrl, resourceType, model, key: previousKey}, 'unscheduled'));
            _adapter.schedule(await buildJob({apiUrl: _apiUrl, resourceType, model}));
        }
    }
};

exports.init = init;
exports.rescheduleAll = rescheduleAll;
