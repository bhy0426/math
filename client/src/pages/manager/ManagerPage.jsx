import { Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../shared/auth';
import { Page } from '../../shared/components';
import MailSettings from './MailSettings';
import MailCompose from './MailCompose';
import GroupManager from './GroupManager';
import MemberManager from './MemberManager';
import MemberSettings from './MemberSettings';
import { managerNavigation, managerTabPath } from './navigation';

export default function ManagerPage() {
    const [params] = useSearchParams();
    const { emailEnabled, fieldsReady } = useAuth();
    const { active, fallback } = managerNavigation(emailEnabled, params.get('tab') || undefined);
    if (!active && fieldsReady) return <Navigate to={managerTabPath(fallback)} replace />;
    return (
        <Page className="page--manager" title={active?.label || '학원 관리'}>
            {active?.id === 'members' && <MemberManager />}
            {active?.id === 'groups' && <GroupManager />}
            {active?.id === 'signup' && <MemberSettings />}
            {active?.id === 'mail' && <MailSettings />}
            {active?.id === 'broadcasts' && <MailCompose />}
        </Page>
    );
}
