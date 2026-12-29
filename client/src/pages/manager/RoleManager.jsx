import HelpTip from '../../shared/HelpTip';
import { api } from '../../shared/api';
import { useAction } from '../../shared/hooks';
import { Field, Form } from '../../shared/components';

export default function RoleManager({ roles, onChange }) {
    const action = useAction();
    function rename(roleId, name) {
        return action.run(() => api('PATCH', '/manager', { roleId, name }), onChange);
    }
    return (
        <section>
            <h3>
                역할 관리
                <HelpTip label="역할 관리">회원 역할과 강의 시청 권한은 별도로 설정합니다.</HelpTip>
            </h3>
            <p role="status">{action.message}</p>

            {roles.map((role) => (
                <Form
                    className="manage-row manage-role"
                    key={`${role.id}:${role.name}`}
                    busy={action.busy}
                    onSubmit={(form) => rename(role.id, form.get('name'))}
                >
                    <p>{role.can_manage ? '관리자' : '사용자'}</p>
                    <Field
                        label="표시 이름"
                        name="name"
                        defaultValue={role.name}
                        maxLength={80}
                        required
                    />
                    <button className="btn btn-primary">이름 수정</button>
                </Form>
            ))}
        </section>
    );
}
