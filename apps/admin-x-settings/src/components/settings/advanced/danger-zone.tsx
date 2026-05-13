import NiceModal from '@ebay/nice-modal-react';
import React from 'react';
import TopLevelGroup from '../../top-level-group';
import UrlConfirmationModal from './danger-zone/url-confirmation-modal';
import {Button, SettingGroupHeader, showToast, withErrorBoundary} from '@tryghost/admin-x-design-system';
import {useDeleteAllContent} from '@tryghost/admin-x-framework/api/db';
import {useGlobalData} from '../../providers/global-data-provider';
import {useHandleError} from '@tryghost/admin-x-framework/hooks';
import {useQueryClient} from '@tryghost/admin-x-framework';
import {useResetAuth} from '@tryghost/admin-x-framework/api/security';

const DangerZone: React.FC<{ keywords: string[] }> = ({keywords}) => {
    const {mutateAsync: deleteAllContent} = useDeleteAllContent();
    const {mutateAsync: resetAuth} = useResetAuth();
    const client = useQueryClient();
    const handleError = useHandleError();
    const {siteData, config} = useGlobalData();

    const siteUrl = siteData?.url ?? '';
    const resetAuthEnabled = Boolean(config?.labs?.dangerZoneResetAuth);

    const handleDeleteAllContent = () => {
        NiceModal.show(UrlConfirmationModal, {
            title: 'Would you really like to delete all content from your blog?',
            prompt: 'This is permanent! No backups, no restores, no magic undo button. We warned you, k?',
            confirmationValue: siteUrl,
            okLabel: 'Delete',
            okRunningLabel: 'Deleting...',
            okColor: 'red',
            onOk: async (modal) => {
                try {
                    await deleteAllContent(null);
                    showToast({
                        title: 'All content deleted from database.',
                        type: 'success'
                    });
                    modal?.remove();
                    await client.refetchQueries();
                } catch (e) {
                    handleError(e);
                }
            }
        });
    };

    const handleResetAuth = () => {
        NiceModal.show(UrlConfirmationModal, {
            title: 'Reset all authentication?',
            prompt: (
                <>
                    This rotates every API key on your site, locks every user&apos;s account, and signs everyone out —
                    including you. Integrations using existing keys will stop working until they&apos;re updated. Each
                    user will be prompted to set a new password the next time they try to sign in. Use this after a
                    suspected credential compromise.
                </>
            ),
            confirmationValue: siteUrl,
            okLabel: 'Reset all authentication',
            okRunningLabel: 'Resetting...',
            okColor: 'red',
            onOk: async (modal) => {
                try {
                    const response = await resetAuth(null);
                    const result = response?.security_action?.[0];
                    showToast({
                        title: `Rotated ${result?.api_keys_rotated ?? 0} API keys and locked ${result?.users_locked ?? 0} users. You will be signed out shortly.`,
                        type: 'success'
                    });
                    modal?.remove();
                    window.location.assign('/ghost/signin/');
                } catch (e) {
                    handleError(e);
                }
            }
        });
    };

    return (
        <TopLevelGroup
            customHeader={
                <SettingGroupHeader description='Permanently delete all posts and tags from the database, a hard reset' title='Danger zone' />
            }
            keywords={keywords}
            navid='dangerzone'
            testId='dangerzone'
        >
            <div className='flex flex-col items-start gap-3'>
                <Button color='red' label='Delete all content' onClick={handleDeleteAllContent} />
                {resetAuthEnabled && (
                    <Button
                        color='red'
                        label='Reset all authentication'
                        onClick={handleResetAuth}
                    />
                )}
            </div>
        </TopLevelGroup>
    );
};

export default withErrorBoundary(DangerZone, 'Danger zone');
