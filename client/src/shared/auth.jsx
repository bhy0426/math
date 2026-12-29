import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { api, sessionCheckEvent } from './api';

import { adminLoginPage } from '../../../shared/login-paths.mjs';

const AuthContext = createContext(null);
const fieldsChangedKey = 'mathsite:member-fields-changed';
const sessionChangedKey = 'mathsite:session-changed';
const sessionCheckInterval = 60_000;
export const useAuth = () => useContext(AuthContext);

// Send a change signal across tabs without storing account or session data.
function signalChange(key) {
    try {
        localStorage.setItem(key, crypto.randomUUID());
    } catch {
        // Tabs without storage access still recheck when focused.
    }
}

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [configuration, setConfiguration] = useState(null);
    const [checkingFields, setCheckingFields] = useState(true);
    const currentUser = useRef(null);
    const checkedSession = useRef(false);
    const checkedConfiguration = useRef(false);
    const currentRequest = useRef(null);
    const retryTimer = useRef(null);
    const changingSession = useRef(false);
    const { pathname } = useLocation();

    const displayUser = useCallback((next) => {
        currentUser.current = next;
        setUser(next);
    }, []);

    const cancelCheck = useCallback(() => {
        currentRequest.current?.abort();
        currentRequest.current = null;
        clearTimeout(retryTimer.current);
        retryTimer.current = null;
    }, []);

    function updateUser(next) {
        const prior = currentUser.current;
        cancelCheck();
        displayUser(next);
        setLoading(false);
        setCheckingFields(false);
        setError('');
        const sessionChanged =
            prior?.id !== next?.id ||
            prior?.role !== next?.role ||
            prior?.canManage !== next?.canManage;
        signalChange(sessionChanged ? sessionChangedKey : fieldsChangedKey);
    }

    async function changeSession(action, { logout = false } = {}) {
        cancelCheck();
        changingSession.current = true;
        try {
            const result = await action();
            updateUser(logout ? null : result.user);
            return result;
        } finally {
            changingSession.current = false;
            setLoading(false);
            setCheckingFields(false);
        }
    }

    const reloadAuth = useCallback(
        async function refresh(savedConfiguration, sessionOnly = false) {
            if (changingSession.current) return;
            if (sessionOnly && (currentRequest.current || retryTimer.current)) return;
            cancelCheck();
            const controller = new AbortController();
            currentRequest.current = controller;
            const options = { signal: controller.signal };
            if (savedConfiguration) {
                checkedConfiguration.current = true;
                setConfiguration(savedConfiguration);
                signalChange(fieldsChangedKey);
            }
            if (!sessionOnly) setCheckingFields(!checkedConfiguration.current);

            try {
                const status = api('GET', '/auth/status', undefined, options).then((result) => {
                    if (controller.signal.aborted) return;
                    const next = result.user ?? null;
                    displayUser(next);
                    // 새 탭 또는 소셜 로그인에서 돌아오면 다른 탭은 실제 계정이 바뀌었는지 조회한다.
                    if (!checkedSession.current && next) signalChange(sessionCheckEvent);
                    checkedSession.current = true;
                });
                const settings =
                    sessionOnly || savedConfiguration
                        ? Promise.resolve(savedConfiguration)
                        : api('GET', '/auth/fields', undefined, options);
                const [auth, fields] = await Promise.allSettled([status, settings]);
                if (controller.signal.aborted) return;
                if (fields.status === 'fulfilled' && fields.value) {
                    checkedConfiguration.current = true;
                    setConfiguration(fields.value);
                }
                const failure =
                    auth.status === 'rejected'
                        ? auth.reason
                        : fields.status === 'rejected'
                          ? fields.reason
                          : null;
                if (!failure) {
                    setError('');
                    return;
                }
                if (!sessionOnly) setError(failure.message);
                if (failure.retryAfterMs) {
                    retryTimer.current = setTimeout(() => {
                        retryTimer.current = null;
                        refresh(undefined, sessionOnly).catch(() => {});
                    }, failure.retryAfterMs);
                }
                throw failure;
            } finally {
                if (currentRequest.current === controller) {
                    currentRequest.current = null;
                    if (!sessionOnly) {
                        setLoading(false);
                        if (!retryTimer.current) setCheckingFields(false);
                    }
                }
            }
        },
        [cancelCheck, displayUser],
    );

    useEffect(() => {
        reloadAuth().catch(() => {});
    }, [pathname, reloadAuth]);

    useEffect(() => {
        let timer;
        let needsFullCheck = false;
        function scheduleCheck(full = false) {
            needsFullCheck ||= full;
            clearTimeout(timer);
            timer = setTimeout(() => {
                const sessionOnly = !needsFullCheck;
                needsFullCheck = false;
                reloadAuth(undefined, sessionOnly).catch(() => {});
            }, 0);
        }
        function checkVisibleSession() {
            if (document.visibilityState === 'visible') scheduleCheck(true);
        }
        function onPageShow(event) {
            if (event.persisted) scheduleCheck(true);
        }
        function onProtectedRequestDenied() {
            if (currentUser.current) scheduleCheck();
        }
        function onStorage(event) {
            if (changingSession.current) return;
            if (event.key === sessionChangedKey) {
                cancelCheck();
                displayUser(null);
                setLoading(true);
                scheduleCheck(true);
            } else if (event.key === sessionCheckEvent) {
                scheduleCheck();
            } else if (event.key === fieldsChangedKey) {
                scheduleCheck(true);
            }
        }

        document.addEventListener('visibilitychange', checkVisibleSession);
        window.addEventListener('focus', checkVisibleSession);
        window.addEventListener('pageshow', onPageShow);
        window.addEventListener('storage', onStorage);
        window.addEventListener(sessionCheckEvent, onProtectedRequestDenied);
        const interval = setInterval(() => {
            if (document.visibilityState === 'visible') scheduleCheck(true);
        }, sessionCheckInterval);
        return () => {
            cancelCheck();
            clearTimeout(timer);
            clearInterval(interval);
            document.removeEventListener('visibilitychange', checkVisibleSession);
            window.removeEventListener('focus', checkVisibleSession);
            window.removeEventListener('pageshow', onPageShow);
            window.removeEventListener('storage', onStorage);
            window.removeEventListener(sessionCheckEvent, onProtectedRequestDenied);
        };
    }, [cancelCheck, displayUser, reloadAuth]);

    return (
        <AuthContext.Provider
            key={user?.id ?? 'guest'}
            value={{
                user,
                setUser: updateUser,
                changeSession,
                loading,
                error,
                reloadAuth,
                fields: configuration?.fields,
                fieldKeys: configuration?.fields?.map((field) => field.key).join(','),
                providers: configuration?.providers || [],
                fieldsReady: !checkingFields && Boolean(configuration),
                passwordLoginEnabled:
                    !checkingFields && configuration?.passwordLoginEnabled === true,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

// The Express API enforces permissions even when a tab displays an old screen.
export function RequireUser({ admin = false, children }) {
    const { user, loading, error, fields } = useAuth();
    if (loading) return <p role="status">로그인 상태 확인 중…</p>;
    if (error && (!user || !fields)) return <p role="alert">{error}</p>;
    if (!user) return <Navigate to={admin ? adminLoginPage : '/login'} replace />;
    if (admin && !user.canManage) return <p role="alert">관리자만 접근할 수 있습니다.</p>;
    return children;
}
