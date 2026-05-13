import {expect, test} from '@playwright/test';
import {globalDataRequests, mockApi} from '@tryghost/admin-x-framework/test/acceptance';

test.describe('DangerZone', async () => {
    test('Delete all content', async ({page}) => {
        const {lastApiRequests} = await mockApi({page, requests: {
            ...globalDataRequests,
            deleteAllContent: {method: 'DELETE', path: '/db/', response: {}}
        }});

        await page.goto('/');

        const dangeZoneSection = page.getByTestId('dangerzone');

        await dangeZoneSection.getByRole('button', {name: 'Delete all content'}).click();

        const modal = page.getByTestId('url-confirmation-modal');
        await modal.getByTestId('url-confirmation-input').fill('http://test.com');
        await modal.getByRole('button', {name: 'Delete', exact: true}).click();

        await expect(page.getByTestId('toast-success')).toContainText('All content deleted from database');

        expect(lastApiRequests.deleteAllContent).toBeTruthy();
    });

    test('Reset all authentication', async ({page}) => {
        const {lastApiRequests} = await mockApi({page, requests: {
            ...globalDataRequests,
            resetAuth: {
                method: 'POST',
                path: '/authentication/reset/',
                response: {
                    security_action: [{action: 'reset_authentication', api_keys_rotated: 4, users_locked: 3}]
                }
            }
        }});

        await page.goto('/');

        const dangeZoneSection = page.getByTestId('dangerzone');
        await dangeZoneSection.getByRole('button', {name: 'Reset all authentication'}).click();

        const modal = page.getByTestId('url-confirmation-modal');
        const okButton = modal.getByRole('button', {name: 'Reset all authentication'});

        // OK stays disabled until the URL matches
        await expect(okButton).toBeDisabled();
        await modal.getByTestId('url-confirmation-input').fill('not-the-right-url');
        await expect(okButton).toBeDisabled();

        await modal.getByTestId('url-confirmation-input').fill('http://test.com');
        await expect(okButton).toBeEnabled();

        await okButton.click();

        expect(lastApiRequests.resetAuth).toBeTruthy();
    });
});
