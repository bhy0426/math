import { Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../shared/auth';
import { Page } from '../../shared/components';
import GroupManager from './GroupManager';
import MemberManager from './MemberManager';
import MemberSettings from './MemberSettings';
import MessageComposer from './MessageComposer';
import './manager.css';
import { managerNavigation, managerTabPath, messageTab } from './navigation';

export default function ManagerPage() {
    const [params] = useSearchParams();
    const { fieldsReady } = useAuth();
    const { active, fallback } = managerNavigation(params.get('tab') || undefined);
    if (!active && fieldsReady) return <Navigate to={managerTabPath(fallback)} replace />;
    return (
        <Page className="page--manager" title={active?.label || '학원 관리'}>
            {active?.id === 'members' && <MemberManager />}
            {active?.id === 'groups' && <GroupManager />}
            {active?.id === messageTab.id && <MessageComposer />}
            {active?.id === 'signup' && <MemberSettings />}
        </Page>
    );
}
