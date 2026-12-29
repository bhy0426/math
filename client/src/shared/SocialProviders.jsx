import { useAuth } from './auth';
import { useResource } from './hooks';
import kakaoSymbol from '../assets/kakao-symbol.svg';
import googleSymbol from '../assets/google-g.png';

// 로그인 수단 설정은 AuthProvider에서 공유한다. 연동/가입 대기 정보가 필요할 때만 조회한다.
export function useSocialProviders(details = false) {
    const { providers, fieldsReady, user } = useAuth();
    const policyKey = JSON.stringify(providers);
    const scope = `${user?.id || 'guest'}:${policyKey}`;
    const statusUrl = (key) =>
        details &&
        fieldsReady &&
        providers.some((provider) => provider.key === key && provider.available)
            ? `/auth/${key}/status`
            : null;
    const kakao = useResource(statusUrl('kakao'), scope);
    const google = useResource(statusUrl('google'), scope);
    const statuses = { kakao, google };
    const visible = fieldsReady ? providers.filter((provider) => provider.enabled) : [];
    return {
        providers: visible.map((provider) => ({
            ...provider,
            status: statuses[provider.key]?.data,
        })),
        policyKey,
        error: visible.map((provider) => statuses[provider.key]?.error).find(Boolean),
    };
}

const actions = {
    login: { path: '', label: (name) => `${name} 로그인` },
    register: { path: '', label: (name) => `${name} 계정으로 가입` },
    link: { path: '/link', label: (name) => `현재 계정에 ${name} 연결` },
    recover: { path: '/recover', label: (name) => `${name}로 본인 인증` },
};

export default function SocialProviders({ providers, action = 'login', search, admin = false }) {
    if (!providers.length) return null;
    const { path, label } = actions[action];
    const isLogin = action === 'login';
    const query = isLogin && search ? '?' + new URLSearchParams({ search }) : '';
    const symbols = { kakao: kakaoSymbol, google: googleSymbol };
    return (
        <div className={`social-actions${isLogin ? ' social-actions--login' : ''}`}>
            {providers.map((provider) => {
                const className = `social-action${isLogin ? ` social-action--${provider.key}` : ''}`;
                const text =
                    isLogin && provider.key === 'google'
                        ? 'Google로 로그인'
                        : label(provider.label);
                const content = (
                    <>
                        {isLogin && (
                            <img className="social-symbol" src={symbols[provider.key]} alt="" />
                        )}
                        <span>
                            {text}
                            {!provider.available && ' (준비 중)'}
                        </span>
                    </>
                );
                return provider.available ? (
                    <a
                        className={className}
                        key={provider.key}
                        href={`/auth/${provider.key}${admin && isLogin ? '/admin' : path}${query}`}
                    >
                        {content}
                    </a>
                ) : (
                    <button className={className} key={provider.key} type="button" disabled>
                        {content}
                    </button>
                );
            })}
        </div>
    );
}
