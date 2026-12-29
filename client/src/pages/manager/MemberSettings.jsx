import HelpTip from '../../shared/HelpTip';
import { useAuth } from '../../shared/auth';
import { api } from '../../shared/api';
import { useAction, useResource } from '../../shared/hooks';
import { Field, Form } from '../../shared/components';
import SocialKeys from './SocialKeys';

export default function MemberSettings() {
    const { user, fields: enabledFields, providers, fieldsReady, reloadAuth } = useAuth();
    const initial = useResource('/manager/member-fields', user.id);
    const fields =
        enabledFields &&
        initial.data?.fields.map(({ key, label }) => ({
            key,
            label,
            enabled: enabledFields.some((field) => field.key === key),
        }));
    const providersReady = initial.data?.providers.every(({ key }) =>
        providers.some((provider) => provider.key === key),
    );
    const action = useAction();
    // 키만 바뀔 때는 저장 전인 로그인 사용 체크를 그대로 둔다.
    const switches = providers.map(({ key, enabled }) => [key, enabled]);
    function refreshSettings() {
        initial.reload();
        return reloadAuth();
    }
    return (
        <section>
            <h3>
                로그인 설정
                <HelpTip label="소셜 로그인 설정">
                    소셜 로그인을 끄면 해당 수단으로 가입·연결·비밀번호 복구도 할 수 없습니다. 기존
                    연결은 유지됩니다.
                </HelpTip>
            </h3>
            <p role="status">{action.message || initial.error}</p>
            <Form
                className="login-options"
                key={JSON.stringify({ fields, switches })}
                busy={action.busy || !fieldsReady || !fields || !providersReady}
                onSubmit={(form) =>
                    action.run(async () => {
                        const result = await api('PATCH', '/manager/member-fields', {
                            fields: fields.map(({ key }) => ({
                                key,
                                enabled: key === 'nickname' || form.has(key),
                            })),
                            providers: providers.map(({ key }) => ({
                                key,
                                enabled: form.has('provider:' + key),
                            })),
                        });
                        try {
                            await refreshSettings();
                        } catch (error) {
                            return {
                                message: `설정은 저장했습니다. 회원 정보 갱신 실패: ${error.message}`,
                            };
                        }
                        return result;
                    })
                }
            >
                {fields
                    ?.filter(({ key }) => key === 'username')
                    .map(({ key, label, enabled }) => (
                        <Field
                            key={key}
                            label={`일반 회원 ${label} 사용`}
                            name={key}
                            type="checkbox"
                            role="switch"
                            defaultChecked={enabled}
                        />
                    ))}
                <h4>소셜 로그인</h4>
                {providers.map(({ key, label, enabled, configured }) => (
                    <div key={key}>
                        <Field
                            label={`${label} 로그인 사용`}
                            name={'provider:' + key}
                            type="checkbox"
                            role="switch"
                            defaultChecked={enabled}
                        />
                        {!configured && <small>{label} 키 미등록</small>}
                    </div>
                ))}

                <button className="btn btn-primary">항목 설정 저장</button>
            </Form>
            {initial.data?.keyAccess && (
                <SocialKeys
                    key={user.id}
                    access={initial.data.keyAccess}
                    providers={initial.data.providers}
                    refresh={refreshSettings}
                />
            )}
        </section>
    );
}
