import { api } from '../../shared/api';
import { Field, Form } from '../../shared/components';
import { useAction, useResource } from '../../shared/hooks';
import PagedAccessSelect, { useAccessOptions } from './PagedAccessSelect';

export default function StudentAccess({ student }) {
    const courses = useAccessOptions('/courses', 'courses', true);
    const course = courses.selected;
    const lectures = useAccessOptions(
        course ? '/courses/' + course.id + '/lectures' : null,
        'lectures',
        true,
    );
    const lecture = lectures.selected;
    const grants = useResource(`/manager/users/${student.id}/lectures`);
    const action = useAction();
    function access(grant, targetId = lecture?.id, expiresAt) {
        return action.run(async () => {
            const result = await api(
                grant ? 'POST' : 'DELETE',
                `/manager/users/${student.id}/lectures` + (grant ? '' : '/' + targetId),
                grant ? { lectureId: targetId, ...(expiresAt ? { expiresAt } : {}) } : undefined,
            );
            grants.reload();
            return result;
        });
    }
    return (
        <section>
            <h3 data-piece="access-title">선택한 학생의 시청 권한</h3>
            <p role="status">
                {action.message || courses.list.error || lectures.list.error || grants.error}
            </p>
            <PagedAccessSelect
                label="시청 권한 관리 대상 강좌"
                paginationLabel="강좌 페이지"
                options={courses}
                disabled={action.busy}
            />
            <PagedAccessSelect
                label="강의"
                paginationLabel="강의 페이지"
                options={lectures}
                disabled={action.busy}
            />
            <button
                className="btn btn-primary"
                disabled={action.busy || !lecture}
                onClick={() => access(true)}
            >
                기본 기간으로 시청 허용
            </button>
            <button
                className="btn btn-danger"
                disabled={action.busy || !lecture}
                onClick={() => access(false)}
            >
                권한 회수
            </button>
            {lecture && (
                <Form
                    className="manage-row"
                    busy={action.busy}
                    onSubmit={(form) =>
                        access(true, lecture.id, new Date(form.get('expiresAt')).toISOString())
                    }
                >
                    <Field
                        label="시청 만료일 지정"
                        name="expiresAt"
                        type="datetime-local"
                        required
                    />
                    <button className="btn btn-primary">지정한 만료일까지 허용</button>
                </Form>
            )}
            <ul className="grant-list">
                {grants.data?.access.map((item) => (
                    <li key={item.lecture_id}>
                        <span>
                            {item.title} · {new Date(item.expires_at).toLocaleString()}까지 ·{' '}
                            {item.valid ? '유효' : '만료·예정'}
                        </span>
                        <button
                            className="btn btn-danger"
                            disabled={action.busy}
                            onClick={() => access(false, item.lecture_id)}
                        >
                            이 권한 회수
                        </button>
                    </li>
                ))}
            </ul>
        </section>
    );
}
