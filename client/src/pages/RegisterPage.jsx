import { useContext } from 'react';
import { SiteLayout } from '../shared/site-design';
import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAction } from '../shared/hooks';
import { Form, Page } from '../shared/components';
import MemberFields, { useRegistrationChecks } from '../shared/MemberFields';
import { useAuth } from '../shared/auth';
import SocialProviders, { useSocialProviders } from '../shared/SocialProviders';
import './account.css';

function SocialRegistration({ onRegistered }) {
    const { fieldsReady } = useAuth();
    const { providers, error } = useSocialProviders(true);
    const pending = providers.find(
        (provider) => provider.available && provider.status?.registrationRequired,
    );
    const action = useAction();
    const checks = useRegistrationChecks();

    return (
        <>
            <p role="status">{action.message || error}</p>
            {pending ? (
                <Form
                    busy={action.busy || !fieldsReady}
                    onSubmit={(form) =>
                        action.run(async () => {
                            const profile = Object.fromEntries(form);
                            checks.requireChecks(profile);
                            const result = await checks.post(
                                '/auth/' + pending.key + '/register',
                                profile,
                            );
                            onRegistered(result.message);
                        })
                    }
                >
                    <p className="account-note">
                        {pending.label} 인증을 마쳤습니다. 학원에서 쓸 닉네임을 입력하세요.
                    </p>
                    <MemberFields checks={checks} />
                    <button data-piece="register" className="btn btn-primary">
                        가입 신청
                    </button>
                    <a className="account-retry" href={'/auth/' + pending.key}>
                        다시 인증하기
                    </a>
                </Form>
            ) : (
                <>
                    <SocialProviders providers={providers} action="register" />
                    {fieldsReady && !providers.some((provider) => provider.available) && (
                        <p>연결된 가입 수단이 없습니다. 학원 관리자에게 문의하세요.</p>
                    )}
                </>
            )}
        </>
    );
}

export default function RegisterPage() {
    const { providers, fieldsReady, loading, user } = useAuth();
    const [confirmation, setConfirmation] = useState('');
    const editingSite = useContext(SiteLayout)?.global;
    if (!loading && user && !editingSite) return <Navigate to="/user" replace />;
    return (
        <Page
            className="page--form account-panel"
            title="회원가입"
            slug="register"
            message={confirmation}
        >
            {!fieldsReady && <p role="status">회원가입 설정 확인 중…</p>}
            {!confirmation && fieldsReady && (
                <>
                    <SocialRegistration
                        key={JSON.stringify(providers)}
                        onRegistered={setConfirmation}
                    />
                </>
            )}
            <p className="account-links">
                <Link to="/login">로그인으로</Link>
            </p>
        </Page>
    );
}
