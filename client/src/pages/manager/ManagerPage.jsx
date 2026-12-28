import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../shared/auth';
import { Field, Page, canEditPage } from '../../shared/components';
import GroupManager from './GroupManager';
import MemberManager from './MemberManager';
import MemberSettings from './MemberSettings';
import MessageComposer from './MessageComposer';
import './manager.css';
import { managerNavigation, managerTabPath, messageTab } from './navigation';
import { pageGuides } from '../../../../shared/page-guides.mjs';

const guestForms = {
    login: { fields: ['기존 로그인 정보', '비밀번호'], button: '로그인' },
    register: { fields: ['닉네임'], button: '가입 신청' },
    reset: { fields: ['새 비밀번호', '새 비밀번호 확인'], button: '새 비밀번호 설정' },
};
const guestPages = Object.keys(guestForms);

// 배치만 확인한다. 계정 정보를 입력하거나 전송할 수 없는 모형이다.
function GuestFormPreview({ slug }) {
    const { fields, button } = guestForms[slug];
    return (
        <fieldset className="guest-form-preview" disabled inert>
            {fields.map((label) => (
                <Field key={label} label={label} />
            ))}
            <button type="button" className="btn btn-primary">
                {button}
            </button>
        </fieldset>
    );
}

export default function ManagerPage() {
    const [params] = useSearchParams();
    const { fieldsReady, user } = useAuth();
    const { active, fallback } = managerNavigation(params.get('tab') || undefined);
    if (!active && fieldsReady) return <Navigate to={managerTabPath(fallback)} replace />;
    // 로그인 상태에서는 손님용 화면으로 갈 수 없으므로 여기서 안내와 배치를 편집한다.
    const signup = active?.id === 'signup' && canEditPage(user);
    const intro = params.get('intro');
    if (signup && guestPages.includes(intro)) {
        return (
            <Page
                key={intro}
                title={pageGuides[intro].title}
                slug={intro}
                className={'page--form account-panel page--' + intro}
                outside={<Link to={managerTabPath(active)}>가입·로그인 설정으로 돌아가기</Link>}
            >
                <GuestFormPreview slug={intro} />
            </Page>
        );
    }
    return (
        <Page
            className="page--manager"
            slug={active && 'manage-' + active.id}
            title={active?.label || '학원 관리'}
            regions={{
                links: signup && (
                    <nav className="intro-links" aria-label="계정 화면 편집">
                        {guestPages.map((slug) => (
                            <Link key={slug} to={managerTabPath(active) + '&intro=' + slug}>
                                {pageGuides[slug].title} 화면 편집
                            </Link>
                        ))}
                    </nav>
                ),
            }}
        >
            {active?.id === 'members' && <MemberManager />}
            {active?.id === 'groups' && <GroupManager />}
            {active?.id === messageTab.id && <MessageComposer />}
            {active?.id === 'signup' && <MemberSettings />}
        </Page>
    );
}
