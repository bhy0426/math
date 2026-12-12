import { useState } from 'react';
import { api } from '../../shared/api';
import { useAuth } from '../../shared/auth';
import { DeleteButton, Field, Form, Pagination } from '../../shared/components';
import { useAction, usePagedResource, useResource } from '../../shared/hooks';
import GroupAccess from './GroupAccess';
import StudentChecklist from './StudentChecklist';

export default function GroupManager() {
    const groups = useResource('/manager/groups');
    const [groupId, setGroupId] = useState('');
    const selectedGroup = groups.data?.groups.find((group) => String(group.id) === groupId);
    const action = useAction();

    async function createGroup(form, element) {
        const result = await api('POST', '/manager/groups', { name: form.get('name') });
        element.reset();
        groups.reload();
        setGroupId(String(result.group.id));
        return result;
    }
    async function changeGroup(method, body) {
        const result = await api(method, '/manager/groups/' + selectedGroup.id, body);
        if (method === 'DELETE') setGroupId('');
        groups.reload();
        return result;
    }
    function saveMembers(changes) {
        return action.run(async () => {
            const result = await api(
                'PATCH',
                `/manager/groups/${selectedGroup.id}/members`,
                changes,
            );
            groups.reload();
            return result;
        });
    }
    return (
        <section>
            <h3>그룹 생성·배정</h3>
            <p role="status">{action.message || groups.error}</p>
            <Form
                className="manage-row"
                busy={action.busy}
                onSubmit={(form, element) => action.run(() => createGroup(form, element))}
            >
                <Field label="새 그룹 이름" name="name" maxLength={80} required />
                <button>그룹 만들기</button>
            </Form>
            <Field
                label="관리할 그룹"
                as="select"
                value={groupId}
                disabled={action.busy || !groups.data}
                onChange={(event) => setGroupId(event.target.value)}
            >
                <option value="">그룹 선택</option>
                {groups.data?.groups.map((group) => (
                    <option key={group.id} value={group.id}>
                        {group.name} ({group.memberIds.length}명)
                    </option>
                ))}
            </Field>
            {selectedGroup && (
                <>
                    <Form
                        className="manage-row"
                        key={selectedGroup.id + ':' + selectedGroup.name}
                        busy={action.busy}
                        onSubmit={(form) =>
                            action.run(() => changeGroup('PATCH', { name: form.get('name') }))
                        }
                    >
                        <Field
                            label="그룹 이름"
                            name="name"
                            defaultValue={selectedGroup.name}
                            maxLength={80}
                            required
                        />
                        <button>이름 저장</button>
                        <DeleteButton
                            onDelete={() => action.run(() => changeGroup('DELETE'))}
                            confirmLabel="확인 · 회원은 유지하고 그룹 삭제"
                        >
                            그룹 삭제
                        </DeleteButton>
                    </Form>
                    <GroupStudents
                        key={selectedGroup.id + ':' + selectedGroup.memberIds.join(',')}
                        group={selectedGroup}
                        onSave={saveMembers}
                        busy={action.busy}
                    />
                </>
            )}
        </section>
    );
}

function GroupStudents({ group, onSave, busy }) {
    const { fields } = useAuth();
    const fieldKeys = fields?.map((field) => field.key).join(',');
    const path = '/manager/users?groupId=' + group.id;
    const members = usePagedResource(path, fieldKeys);
    const currentGroup = useResource(path + '&scope=access', fieldKeys);
    const selection = useAction();
    const assigned = new Set(group.memberIds);
    const [selectedIds, setSelectedIds] = useState(group.memberIds);
    const [knownIds, setKnownIds] = useState(null);
    const candidates = members.data?.users || [];
    const allIds =
        members.page === 1 && members.data && !members.hasNext
            ? candidates.map((user) => user.id)
            : knownIds;
    const allSelected = Boolean(allIds?.length && allIds.every((id) => selectedIds.includes(id)));
    const disabled = busy || selection.busy;

    function toggleAll() {
        return selection.run(async () => {
            const { userIds } = await api('GET', path + '&idsOnly=1');
            setKnownIds(userIds);
            setSelectedIds((previous) =>
                userIds.every((id) => previous.includes(id)) ? [] : userIds,
            );
        });
    }
    const addUserIds = selectedIds.filter((id) => !assigned.has(id));
    const removeUserIds = group.memberIds.filter((id) => !selectedIds.includes(id));
    return (
        <>
            <section>
                <h4>학생 배정</h4>
                <p role="status">{selection.message || members.error || currentGroup.error}</p>
                <p>선택한 학생 {selectedIds.length}명</p>
                <StudentChecklist
                    label={group.name + ' 소속 학생'}
                    students={candidates}
                    selectedIds={selectedIds}
                    onChange={setSelectedIds}
                    disabled={disabled}
                    toggleAll={toggleAll}
                    allSelected={allSelected}
                />
                <Pagination list={members} />
                <button
                    type="button"
                    className="action-primary"
                    disabled={disabled || (!addUserIds.length && !removeUserIds.length)}
                    onClick={() => onSave({ addUserIds, removeUserIds })}
                >
                    학생 배정 저장
                </button>
            </section>
            {currentGroup.data && (
                <GroupAccess group={group} students={currentGroup.data.users} busy={busy} />
            )}
        </>
    );
}
