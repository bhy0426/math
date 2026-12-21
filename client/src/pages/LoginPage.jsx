import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../shared/auth';
import { api } from '../shared/api';
import { useAction } from '../shared/hooks';
import { Field, Form, Page } from '../shared/components';
import SocialProviders, { useSocialProviders } from '../shared/SocialProviders';

export default function LoginPage() {
    const { user, changeSession, loading, fieldsReady, passwordLoginEnabled } = useAuth();
    const [params] = useSearchParams();
    const { providers } = useSocialProviders();
    const action = useAction();
    const result = providers.map(({ key }) => params.get(key)).find(Boolean);
    const messages = {
        approval: '관리자 승인이 필요하거나 정지된 계정입니다.',
        cancelled: '소셜 로그인을 취소했습니다.',
    };
    if (!loading && user) return <Navigate to={user.canManage ? '/manager' : '/courses'} replace />;
    if (result === 'register') return <Navigate to="/register" replace />;
    return (
        <Page
            className="page--form page--login"
            title="로그인"
            slug="login"
            message={action.message || messages[result]}
        >
            {!fieldsReady && <p role="status">로그인 설정 확인 중…</p>}
            {passwordLoginEnabled && (
                <Form
                    busy={action.busy || !fieldsReady}
                    onSubmit={(form) =>
                        action.run(async () => {
                            const response = await changeSession(() =>
                                api('POST', '/auth/login', Object.fromEntries(form)),
                            );
                            if (response.user?.canManage) {
                                window.location.replace('/manager');
                            }
                            return response;
                        })
                    }
                >
                    <Field
                        label="기존 로그인 정보"
                        name="identifier"
                        type="text"
                        maxLength={254}
                        autoComplete="username"
                        required
                    />
                    <Field
                        label="비밀번호"
                        name="password"
                        type="password"
                        autoComplete="current-password"
                        required
                    />
                    <button className="btn btn-primary login-submit">로그인</button>
                </Form>
            )}
            <SocialProviders providers={providers} />
            <p className="login-links">
                <Link to="/register">회원가입</Link>
                {providers.some((provider) => provider.available) && (
                    <>
                        {' '}
                        · <Link to="/reset">비밀번호 찾기</Link>
                    </>
                )}
            </p>
        </Page>
    );
}
