import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../shared/auth';
import { api } from '../shared/api';
import { useAction, useResource } from '../shared/hooks';
import useBoardList from './boards/useBoardList';
import { DeleteButton, Field, Form, Page, Pagination } from '../shared/components';

export default function BoardsPage() {
    const { user } = useAuth();
    const [params, setParams] = useSearchParams();
    const boardId = params.get('boardId');
    const selectedId = /^[1-9]\d*$/.test(boardId) ? boardId : null;
    const [draftKey, setDraftKey] = useState(0);
    const boardPath = selectedId ? '/boards/' + selectedId : '/boards';
    const list = useBoardList();
    const detail = useResource(selectedId ? boardPath : null);
    const selected = detail.data?.board;
    const action = useAction();
    const draftSubmission = useRef(null);
    function reset() {
        draftSubmission.current = null;
        setParams({}, { replace: true });
        setDraftKey((value) => value + 1);
        list.reload();
    }
    function saveBoard(form) {
        const method = selected ? 'PATCH' : 'POST';
        const body = {
            title: form.get('title'),
            content: form.get('content'),
            popupEnabled: form.has('popupEnabled'),
            isPinned: form.has('isPinned'),
        };
        if (method === 'PATCH') return action.run(() => api(method, boardPath, body), reset);
        const draft = JSON.stringify(body);
        if (draftSubmission.current?.draft !== draft)
            draftSubmission.current = { draft, key: crypto.randomUUID() };
        const idempotencyKey = draftSubmission.current.key;
        return action.run(() => api('POST', boardPath, body, { idempotencyKey }), reset);
    }
    function deleteBoard() {
        return action.run(() => api('DELETE', boardPath), reset);
    }
    return (
        <Page title="공지사항" slug="boards" message={action.message || list.error || detail.error}>
            <div className="board-layout">
                <div className="table-scroll">
                    <table className="data-table">
                        <caption className="sr-only">공지 목록</caption>
                        <thead>
                            <tr>
                                <th scope="col" className="table-number">
                                    번호
                                </th>
                                <th scope="col" className="table-title">
                                    공지 제목
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {list.data?.boards.map((board) => (
                                <tr key={board.id}>
                                    <td className="table-number">{board.id}</td>
                                    <td className="table-title">
                                        <button
                                            type="button"
                                            className="table-link"
                                            onClick={() => setParams({ boardId: board.id })}
                                        >
                                            {board.is_pinned && <strong>[고정] </strong>}
                                            {board.title}
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <Pagination list={list} />
                </div>
                <div className="board-detail">
                    {detail.error && <button onClick={() => setParams({})}>목록으로</button>}
                    {selected && (
                        <section>
                            <h3>{selected.title}</h3>
                            <p className="content">{selected.content}</p>
                        </section>
                    )}
                    {user.canManage && (!selectedId || selected) && (
                        <section>
                            <h3>공지 작성·수정</h3>
                            <Form
                                key={selectedId || `new-${draftKey}`}
                                busy={action.busy}
                                onSubmit={saveBoard}
                            >
                                <Field
                                    label="제목"
                                    name="title"
                                    defaultValue={selected?.title || ''}
                                    maxLength={160}
                                    required
                                />
                                <Field
                                    label="내용"
                                    as="textarea"
                                    name="content"
                                    defaultValue={selected?.content || ''}
                                    required
                                />
                                <button>저장</button>
                                <Field
                                    label="공지 상단 고정"
                                    name="isPinned"
                                    type="checkbox"
                                    defaultChecked={Boolean(selected?.is_pinned)}
                                />
                                <Field
                                    label="로그인 시 팝업 표시 (최신 설정 공지 1개)"
                                    name="popupEnabled"
                                    type="checkbox"
                                    defaultChecked={Boolean(selected?.popup_enabled)}
                                />
                                <button type="button" onClick={reset}>
                                    새 공지
                                </button>
                                {selected && (
                                    <DeleteButton key={selected.id} onDelete={deleteBoard} />
                                )}
                            </Form>
                        </section>
                    )}
                </div>
            </div>
        </Page>
    );
}
