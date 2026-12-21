import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../shared/auth';
import { api } from '../shared/api';
import { useAction, usePagedResource, useResource } from '../shared/hooks';
import { DeleteButton, Field, Form, Page, Pagination } from '../shared/components';
import orderNumber from '../shared/orderNumber';

export default function InfoPage() {
    const { user } = useAuth();
    return (
        <Page
            title="학원 소개 · Q&A"
            slug="info"
            fallback={<p>MathSite는 강좌와 강의 영상을 제공하는 수학 학원 사이트입니다.</p>}
        >
            <h3 id="qna">Q&amp;A</h3>
            {user ? (
                <Questions user={user} />
            ) : (
                <p>
                    질문을 보거나 작성하려면 <Link to="/login">로그인</Link>하세요.
                </p>
            )}
        </Page>
    );
}

function Questions({ user }) {
    const [selectedId, setSelectedId] = useState(null);
    const [draftKey, setDraftKey] = useState(0);
    const questionPath = selectedId ? '/info/qna/' + selectedId : '/info/qna';
    const list = usePagedResource('/info/qna');
    const detail = useResource(selectedId ? questionPath : null);
    const selected = detail.data?.question;
    const editable = !selected || selected.user_id === user.id;
    const action = useAction();
    function reset() {
        setSelectedId(null);
        setDraftKey((value) => value + 1);
        list.reload();
    }
    function saveQuestion(form) {
        const method = selected ? 'PATCH' : 'POST';
        const body = {
            title: form.get('title'),
            content: form.get('content'),
            isPrivate: form.has('isPrivate'),
        };
        return action.run(() => api(method, questionPath, body), reset);
    }
    function deleteQuestion() {
        return action.run(() => api('DELETE', questionPath), reset);
    }
    function saveAnswer(form) {
        const method = selected.answer === null ? 'POST' : 'PATCH';
        const body = { answer: form.get('answer') };
        return action.run(() => api(method, questionPath + '/answer', body), detail.reload);
    }
    function deleteAnswer() {
        return action.run(() => api('DELETE', questionPath + '/answer'), detail.reload);
    }
    return (
        <section>
            <p role="status">{action.message || list.error || detail.error}</p>
            <div className="table-scroll">
                <table className="data-table">
                    <caption className="sr-only">질문 목록</caption>
                    <thead>
                        <tr>
                            <th scope="col" className="table-number">
                                번호
                            </th>
                            <th scope="col" className="table-title">
                                질문 제목
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {list.data?.questions.map((question, index) => (
                            <tr key={question.id}>
                                <td className="table-number">
                                    {orderNumber(list.data.pagination, index)}
                                </td>
                                <td className="table-title">
                                    <button
                                        type="button"
                                        className="table-link"
                                        onClick={() => setSelectedId(question.id)}
                                    >
                                        {question.title}
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <Pagination list={list} />
            <button className="action-primary" onClick={reset}>
                새 질문
            </button>
            {(!selectedId || selected) && (
                <>
                    <h3>{selected ? '질문 상세' : '질문 작성'}</h3>
                    <Form
                        key={selectedId || `new-${draftKey}`}
                        busy={action.busy}
                        onSubmit={saveQuestion}
                    >
                        <Field
                            label="제목"
                            name="title"
                            defaultValue={selected?.title || ''}
                            readOnly={!editable}
                            maxLength={160}
                            required
                        />
                        <Field
                            label="내용"
                            as="textarea"
                            name="content"
                            defaultValue={selected?.content || ''}
                            readOnly={!editable}
                            required
                        />
                        <Field
                            label="비공개 질문"
                            name="isPrivate"
                            type="checkbox"
                            defaultChecked={selected ? Boolean(selected.is_private) : true}
                            disabled={!editable}
                        />
                        {editable && <button>저장</button>}
                        {selected && (editable || user.canManage) && (
                            <DeleteButton key={selected.id} onDelete={deleteQuestion} />
                        )}
                    </Form>
                </>
            )}
            {selected && (
                <section className={user.canManage ? 'edit-region edit-form' : undefined}>
                    <h3>답변</h3>
                    <p className="content">{selected.answer || '등록된 답변이 없습니다.'}</p>
                    {user.canManage && (
                        <Form
                            key={`${selected.id}:${selected.answer}`}
                            busy={action.busy}
                            onSubmit={saveAnswer}
                        >
                            <Field
                                label="답변"
                                as="textarea"
                                name="answer"
                                placeholder="풀이에서 막힌 부분과 다음 단계를 설명해 주세요."
                                defaultValue={selected.answer || ''}
                                required
                            />
                            <button>답변 저장</button>
                            {selected.answer !== null && (
                                <DeleteButton onDelete={deleteAnswer}>답변 삭제</DeleteButton>
                            )}
                        </Form>
                    )}
                </section>
            )}
        </section>
    );
}
