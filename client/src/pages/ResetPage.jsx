import { useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { api } from '../shared/api';
import { useAction, useResource } from '../shared/hooks';
import { Field, Form, Page } from '../shared/components';
import { useAuth } from '../shared/auth';
import SocialProviders, { useSocialProviders } from '../shared/SocialProviders';
import './account.css';

export default function ResetPage() {
    const [params, setParams] = useSearchParams();
    const { fieldsReady } = useAuth();
    const { providers, policyKey } = useSocialProviders();
    const recovery = useResource(fieldsReady ? '/auth/reset/status' : null, policyKey);
    const verified = Boolean(
        fieldsReady &&
        recovery.data?.verified &&
        providers.some(
            (provider) =>
                provider.available &&
                provider.key === recovery.data.provider &&
                provider.revision === recovery.data.revision,
        ),
    );
    const [done, setDone] = useState(false);
    const action = useAction();
    const result = providers.map(({ key }) => params.get(key)).find(Boolean);
    const messages = {
        cancelled: '본인 인증을 취소했습니다.',
        unlinked: '미리 연결된 활성 회원 계정을 찾을 수 없습니다. 관리자에게 문의하세요.',
    };
    if (params.has('token')) {
        const remaining = new URLSearchParams(params);
        remaining.delete('token');
        return <Navigate to={{ pathname: '/reset', search: remaining.toString() }} replace />;
    }
    return (
        <Page
            className="page--form account-panel"
            title="비밀번호 찾기"
            slug="reset"
            message={action.message || recovery.error || messages[result]}
        >
            {!fieldsReady && <p role="status">로그인 설정 확인 중…</p>}
            {fieldsReady && !verified && !done && (
                <section>
                    {providers.some((provider) => provider.available) && (
                        <p className="account-note">
                            미리 연결한 소셜 계정으로 인증한 뒤 5분 안에 새 비밀번호를 설정하세요.
                        </p>
                    )}
                    <SocialProviders providers={providers} action="recover" />
                    {!providers.some((provider) => provider.available) && (
                        <p>현재 사용할 수 있는 복구 수단이 없습니다. 학원 관리자에게 문의하세요.</p>
                    )}
                </section>
            )}
            {verified && !done && (
                <Form
                    busy={action.busy}
                    onSubmit={(form) =>
                        action.run(async () => {
                            if (form.get('password') !== form.get('confirmPassword'))
                                throw new Error('비밀번호가 일치하지 않습니다.');
                            const response = await api('POST', '/auth/reset', {
                                password: form.get('password'),
                            });
                            setDone(true);
                            setParams({}, { replace: true });
                            return response;
                        })
                    }
                >
                    <Field
                        label="새 비밀번호"
                        name="password"
                        type="password"
                        minLength={8}
                        maxLength={128}
                        autoComplete="new-password"
                        required
                    />
                    <Field
                        label="새 비밀번호 확인"
                        name="confirmPassword"
                        type="password"
                        minLength={8}
                        maxLength={128}
                        autoComplete="new-password"
                        required
                    />
                    <button className="btn btn-primary">새 비밀번호 설정</button>
                </Form>
            )}
            <p className="account-links">
                <Link to="/login">로그인으로</Link>
            </p>
        </Page>
    );
}
