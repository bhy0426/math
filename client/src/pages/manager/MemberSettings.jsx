import { Link } from 'react-router-dom';
import { useAuth } from '../../shared/auth';
import { api } from '../../shared/api';
import { useAction, useResource } from '../../shared/hooks';
import { Field, Form } from '../../shared/components';

export default function MemberSettings() {
    const {
        fields: enabledFields,
        providers,
        fieldsReady,
        emailEnabled,
        canRequestResetEmail,
        reloadAuth,
    } = useAuth();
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
            <h3>가입과 로그인에 사용할 항목</h3>
            <p>
                항목을 꺼도 기존 회원 정보는 보관됩니다. 회원 목록에는 켜져 있는 닉네임, 아이디,
                이메일 순으로 처음 사용 가능한 값이 표시됩니다. 표시할 값이 없으면 회원 번호가
                보입니다.
            </p>
            <p>
                아이디와 이메일 중 켜 둔 항목으로 로그인할 수 있습니다. 닉네임은 화면 표시용입니다.
                이메일을 켜면 새 회원은 이메일 인증코드로, 끄면 사용 중인 카카오·구글 계정으로
                가입합니다.
            </p>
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
                            fields: fields.map(({ key }) => ({ key, enabled: form.has(key) })),
                            providers: providers.map(({ key }) => ({
                                key,
                                enabled: form.has('provider:' + key),
                            })),
                        });
                        try {
                            await reloadAuth({
                                fields: result.fields.filter((field) => field.enabled),
                                providers: result.providers,
                                canRequestResetEmail: result.canRequestResetEmail,
                            });
                        } catch (error) {
                            return {
                                message: `설정은 저장했습니다. 회원 정보 갱신 실패: ${error.message}`,
                            };
                        }
                        return result;
                    })
                }
            >
                {fields?.map(({ key, label, enabled }) => (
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
                <p>
                    아이디 또는 이메일은 하나 이상 사용해야 합니다. 이메일을 끄려면 이용 가능한 소셜
                    로그인이 필요합니다. 기존 회원의 유일한 로그인 수단을 없애는 변경은 저장되지
                    않습니다.
                </p>
                <button>항목 설정 저장</button>
            </Form>
            {fieldsReady && emailEnabled && !canRequestResetEmail && (
                <p>
                    가입 인증 메일을 보내려면 <Link to="/manager?tab=mail">메일 관리</Link>에서 발신
                    계정의 등록과 연결 상태를 확인하세요.
                </p>
            )}
        </section>
    );
}
