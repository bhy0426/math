import { useRef, useState } from 'react';
import { api } from '../../shared/api';
import { useAuth } from '../../shared/auth';
import { Field, Form, Pagination } from '../../shared/components';
import { useAction, usePagedResource, useResource } from '../../shared/hooks';
import StudentChecklist from './StudentChecklist';
import '../notifications.css';

const audiences = [
    ['students', '개별 수강생'],
    ['groups', '그룹 선택'],
    ['all', '전체 수강생'],
];

export default function MessageComposer() {
    const [audience, setAudience] = useState('');
    const [selected, setSelected] = useState([]);
    const sending = useRef(false);
    const action = useAction();
    const ready = audience === 'all' || selected.length > 0;
    const target = {
        students: `선택한 수강생 ${selected.length}명`,
        groups: `선택한 그룹 ${selected.length}개의 수강생`,
        all: '전체 수강생',
    }[audience];

    function choose(value) {
        setAudience(value);
        setSelected([]);
    }

    async function send(data, form) {
        if (!ready || sending.current) return;
        const title = data.get('title').trim();
        const content = data.get('content').trim();
        if (!title || !content) {
            const field = form.elements.namedItem(!title ? 'title' : 'content');
            field.setCustomValidity('공백 외의 문자를 입력하세요.');
            field.reportValidity();
            return;
        }
        const question = `‘${title}’ 쪽지를 ${target}에게 발송할까요?`;
        if (!window.confirm(question + '\n발송 후에는 취소할 수 없습니다.')) return;
        const body = { title, content, audience };
        if (audience === 'students') body.userIds = selected.map(Number);
        if (audience === 'groups') body.groupIds = selected.map(Number);

        sending.current = true;
        try {
            const result = await action.run(() => api('POST', '/notifications/messages', body));
            if (result?.sentCount > 0) {
                form.reset();
                choose('');
            }
        } finally {
            sending.current = false;
        }
    }

    return (
        <Form
            className="message-composer"
            onSubmit={send}
            onInput={(event) => event.target.setCustomValidity('')}
            busy={action.busy}
        >
            <fieldset className="message-audience">
                <legend>받는 사람</legend>
                {audiences.map(([value, label]) => (
                    <label key={value}>
                        <input
                            type="radio"
                            name="audience"
                            value={value}
                            checked={audience === value}
                            onChange={() => choose(value)}
                        />
                        {label}
                    </label>
                ))}
            </fieldset>
            <p>발송 시점에 승인된 수강생에게만 보냅니다. 여러 그룹에 속해도 한 번만 받습니다.</p>
            {audience === 'students' && <Students selected={selected} onChange={setSelected} />}
            {audience === 'groups' && <Groups selected={selected} onChange={setSelected} />}
            <Field label="쪽지 제목" name="title" maxLength={160} required />
            <Field label="쪽지 내용" name="content" as="textarea" maxLength={10000} required />
            <div className="message-send">
                <strong>{target || '받는 사람을 선택하세요.'}</strong>
                <button type="submit" disabled={!ready}>
                    쪽지 발송
                </button>
            </div>
            <p role="status">{action.busy ? '쪽지를 보내는 중…' : action.message}</p>
        </Form>
    );
}

function Students({ selected, onChange }) {
    const { fields } = useAuth();
    const list = usePagedResource('/manager/users', fields?.map((field) => field.key).join(','));
    const students = (list.data?.users || []).filter(
        (user) => user.status === 'active' && !user.canManage,
    );

    // 현재 페이지의 선택만 바꾸고 다른 페이지에서 고른 학생은 유지한다.
    function togglePage() {
        const ids = students.map((student) => student.id);
        const others = selected.filter((id) => !ids.includes(id));
        onChange(ids.every((id) => selected.includes(id)) ? others : [...others, ...ids]);
    }

    return (
        <div className="message-recipients">
            {list.data ? (
                <StudentChecklist
                    label="이 페이지의 수강생"
                    students={students}
                    selectedIds={selected}
                    onChange={onChange}
                    toggleAll={togglePage}
                />
            ) : (
                <p role="status">{list.error || '수강생을 불러오는 중…'}</p>
            )}
            <Pagination list={list} label="수강생 목록 페이지" />
        </div>
    );
}

function Groups({ selected, onChange }) {
    const { data, error } = useResource('/manager/groups');
    return (
        <fieldset className="message-recipients selection-list">
            <legend>받는 그룹</legend>
            {!data && <p role="status">{error || '그룹을 불러오는 중…'}</p>}
            {data?.groups.length === 0 && <p>등록된 그룹이 없습니다.</p>}
            <div className="selection-grid">
                {data?.groups.map(({ id, name }) => (
                    <label key={id}>
                        <input
                            type="checkbox"
                            checked={selected.includes(id)}
                            onChange={(event) =>
                                onChange(
                                    event.target.checked
                                        ? [...selected, id]
                                        : selected.filter((value) => value !== id),
                                )
                            }
                        />
                        {name}
                    </label>
                ))}
            </div>
        </fieldset>
    );
}
