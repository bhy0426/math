import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../shared/auth';
import { Page, canEditPage } from '../../shared/components';
import GroupManager from './GroupManager';
import MemberManager from './MemberManager';
import MemberSettings from './MemberSettings';
import MessageComposer from './MessageComposer';
import './manager.css';
import { managerNavigation, managerTabPath, messageTab } from './navigation';

export default function ManagerPage() {
    const [params] = useSearchParams();
    const { fieldsReady, user } = useAuth();
    const { active, fallback } = managerNavigation(params.get('tab') || undefined);
    if (!active && fieldsReady) return <Navigate to={managerTabPath(fallback)} replace />;
    // 로그인 상태에서는 손님용 화면으로 갈 수 없으므로 안내 본문만 여기서 편집한다.
    const signup = active?.id === 'signup' && canEditPage(user);
    const intro = params.get('intro');
    if (signup && (intro === 'login' || intro === 'register')) {
        const login = intro === 'login';
        return (
            <Page
                key={intro}
                title={login ? '로그인' : '회원가입'}
                slug={intro}
                className={login ? 'intro-login' : 'intro-register'}
            >
                <Link to={managerTabPath(active)}>가입·로그인 설정으로 돌아가기</Link>
            </Page>
        );
    }
    return (
        <Page className="page--manager" title={active?.label || '학원 관리'}>
            {active?.id === 'members' && <MemberManager />}
            {active?.id === 'groups' && <GroupManager />}
            {active?.id === messageTab.id && <MessageComposer />}
            {signup && (
                <nav className="intro-links" aria-label="안내 영역 편집">
                    <Link to={managerTabPath(active) + '&intro=login'}>로그인 안내 편집</Link>
                    <Link to={managerTabPath(active) + '&intro=register'}>회원가입 안내 편집</Link>
                </nav>
            )}
            {active?.id === 'signup' && <MemberSettings />}
        </Page>
    );
}
