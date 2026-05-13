import {SettingsPage} from '@/admin-pages';
import {expect, test} from '@/helpers/playwright';

test.describe('Ghost Admin - Danger Zone security actions', () => {
    test('reset all authentication button - URL confirmation gates the action', async ({page}) => {
        const settingsPage = new SettingsPage(page);
        await settingsPage.dangerZoneSection.goto();

        await expect(settingsPage.dangerZoneSection.resetAuthButton).toBeVisible();

        await settingsPage.dangerZoneSection.openResetAuthModal();

        // OK button is disabled until the site URL is typed correctly
        await expect(settingsPage.dangerZoneSection.resetAuthOkButton).toBeDisabled();

        await settingsPage.dangerZoneSection.typeConfirmation('not-the-right-url');
        await expect(settingsPage.dangerZoneSection.resetAuthOkButton).toBeDisabled();
    });
});
