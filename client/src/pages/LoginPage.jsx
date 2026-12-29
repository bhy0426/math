import { useContext } from 'react';
import { SiteLayout } from '../shared/site-design';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../shared/auth';
import { searchHref } from '../shared/site-navigation';
import { api } from '../shared/api';
import { useAction } from '../shared/hooks';
import { Field, Form, Page } from '../shared/components';
import SocialProviders, { useSocialProviders } from '../shared/SocialProviders';
import './account.css';

export default function LoginPage({ admin = false }) {
    const { user, changeSession, loading, fields, fieldsReady, passwordLoginEnabled } = useAuth();
    const [params] = useSearchParams();
    const search = !admin && params.get('search')?.trim().slice(0, 160);
    const { providers } = useSocialProviders();
    const action = useAction();
    const result = providers.map(({ key }) => params.get(key)).find(Boolean);
    const messages = {
        approval: '관리자 승인이 필요하거나 정지된 계정입니다.',
        denied: '이 화면에서 로그인할 수 없는 계정입니다.',
        cancelled: '소셜 로그인을 취소했습니다.',
    };
    const editingSite = useContext(SiteLayout)?.global;
    if (!loading && user && (!editingSite || admin))
        return (
            <Navigate
                to={search ? searchHref(search) : user.canManage ? '/manager' : '/courses'}
                replace
            />
        );
    if (!admin && result === 'register') return <Navigate to="/register" replace />;
    return (
        <Page
            className={`page--form page--login account-panel${admin ? ' admin-signin' : ''}`}
            title={admin ? '관리자 로그인' : '로그인'}
            slug={admin ? undefined : 'login'}
            message={action.message || messages[result]}
        >
            {!admin && !fieldsReady && <p role="status">로그인 설정 확인 중…</p>}
            {(admin || passwordLoginEnabled) && (
                <Form
                    busy={action.busy || (!admin && !fieldsReady)}
                    onSubmit={(form) =>
                        action.run(async () => {
                            const response = await changeSession(() =>
                                api(
                                    'POST',
                                    admin ? '/auth/admin/login' : '/auth/login',
                                    Object.fromEntries(form),
                                ),
                            );
                            if (response.user?.canManage && !search) {
                                window.location.replace('/manager');
                            }
                            return response;
                        })
                    }
                >
                    <Field
                        label={
                            admin || fields?.some((f) => f.key === 'username' && f.enabled)
                                ? '아이디 또는 이메일'
                                : '이메일'
                        }
                        piece="field-identifier"
                        name="identifier"
                        type="text"
                        maxLength={254}
                        autoComplete="username"
                        required
                    />
                    <Field
                        label="비밀번호"
                        piece="field-password"
                        name="password"
                        type="password"
                        autoComplete="current-password"
                        required
                    />
                    <button data-piece="login" className="btn btn-primary login-submit">
                        {admin ? '관리자 로그인' : '로그인'}
                    </button>
                </Form>
            )}
            <SocialProviders providers={providers} search={search} admin={admin} />
            <nav className="login-links account-links" aria-label="계정 도움말">
                {admin ? (
                    <Link to="/login">회원 로그인</Link>
                ) : (
                    <Link data-piece="register-link" to="/register">
                        회원가입
                    </Link>
                )}
                {providers.some((provider) => provider.available) && (
                    <Link data-piece="reset-link" to="/reset">
                        비밀번호 찾기
                    </Link>
                )}
            </nav>
        </Page>
    );
}
