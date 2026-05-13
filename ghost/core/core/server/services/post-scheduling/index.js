const events = require('../../lib/common/events');
const PostSchedulerService = require('./post-scheduler-service');
const {buildJob, SCHEDULED_RESOURCES} = PostSchedulerService;
const {sequence} = require('@tryghost/promise');

/**
 * @description Load all scheduled posts/pages from database.
 * @return {Promise}
 */
const loadScheduledResources = async function () {
    const api = require('../../api').endpoints;

    const results = await sequence(SCHEDULED_RESOURCES.map(resourceType => async () => {
        const result = await api.schedules.getScheduled.query({
            options: {
                resource: resourceType
            }
        });

        return result[resourceType] || [];
    }));

    return SCHEDULED_RESOURCES.reduce(function (obj, entry, index) {
        return Object.assign(obj, {
            [entry]: results[index]
        });
    }, {});
};

/**
 * Pre-build the unschedule + schedule job specs for every resource currently
 * marked as scheduled in the DB.
 */
const resolvePreScheduled = async function (apiUrl) {
    const scheduled = await loadScheduledResources();
    const preScheduled = [];
    for (const resourceType of Object.keys(scheduled)) {
        for (const model of scheduled[resourceType]) {
            preScheduled.push({
                unscheduleJob: await buildJob({apiUrl, resourceType, model}, 'unscheduled'),
                scheduleJob: await buildJob({apiUrl, resourceType, model})
            });
        }
    }
    return preScheduled;
};

const init = async ({adapter, apiUrl}) => {
    const preScheduled = adapter.rescheduleOnBoot ? await resolvePreScheduled(apiUrl) : [];
    return new PostSchedulerService({
        apiUrl,
        adapter,
        events,
        preScheduled
    });
};

exports.init = init;
