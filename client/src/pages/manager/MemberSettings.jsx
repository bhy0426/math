import { useAuth } from '../../shared/auth';
import { api } from '../../shared/api';
import { useAction, useResource } from '../../shared/hooks';
import { Field, Form } from '../../shared/components';

export default function MemberSettings() {
    const { fields: enabledFields, providers, fieldsReady, reloadAuth } = useAuth();
    const initial = useResource('/manager/member-fields');
    const fields =
        enabledFields &&
        initial.data?.fields.map(({ key, label }) => ({
            key,
            label,
            enabled: enabledFields.some((field) => field.key === key),
        }));
    const action = useAction();
    return (
        <section>
            <h3>로그인 설정</h3>
            <p>새 회원은 카카오 또는 구글로 인증한 뒤 닉네임만 입력합니다.</p>
            <p>아이디는 기존 비밀번호 로그인과 프로필 수정에 사용할 수 있습니다.</p>
            <p>
                소셜 로그인을 끄면 로그인·가입·계정 연결·비밀번호 복구에서 해당 수단이 사라집니다.
                기존 연결 정보는 보관하며, 다시 켜면 새 인증부터 이용할 수 있습니다.
            </p>
            <p role="status">{action.message || initial.error}</p>
            <Form
                key={JSON.stringify({ fields, providers })}
                busy={action.busy || !fieldsReady || !fields || providers.length !== 2}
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
                            await reloadAuth();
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
                            label={`${label} 사용`}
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
                        {!configured && (
                            <p>
                                {label} 연결 설정이 필요합니다. 사용을 켜도 설정 전에는 로그인할 수
                                없습니다.
                            </p>
                        )}
                    </div>
                ))}
                <p>기존 회원의 마지막 로그인 수단을 없애는 변경은 저장할 수 없습니다.</p>
                <button>항목 설정 저장</button>
            </Form>
        </section>
    );
}
