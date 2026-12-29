import { useState } from 'react';
import { api } from '../../shared/api';
import { useAction, usePagedResource, useResource } from '../../shared/hooks';
import { DeleteButton, Field, Form, ListState, Pagination } from '../../shared/components';
import { useAuth } from '../../shared/auth';
import RoleManager from './RoleManager';
import StudentAccess from './StudentAccess';
import MemberFields, { profileChanges } from '../../shared/MemberFields';
import { memberLabel } from '../../shared/memberLabel.mjs';
import './member-filter.css';

const states = { active: '승인', pending: '승인 대기', suspended: '정지' };
const columns = { name: '닉네임', role: '역할', status: '상태', note: '비고' };

function MemberFilters({ status, busy, onFilter, onReset }) {
    const [term, setTerm] = useState('');
    return (
        <div className="member-filters">
            <div className="member-states" role="group" aria-label="회원 상태">
                {Object.entries({ '': '전체', ...states }).map(([key, label]) => (
                    <button
                        type="button"
                        key={key}
                        disabled={busy}
                        data-piece={'filter-' + (key || 'all')}
                        aria-pressed={status === key}
                        onClick={() => onFilter(key, term)}
                    >
                        {label}
                    </button>
                ))}
            </div>
            <form
                role="search"
                aria-label="회원 검색"
                onSubmit={(event) => {
                    event.preventDefault();
                    onFilter(status, term);
                }}
            >
                <input
                    type="search"
                    aria-label="회원 검색어"
                    maxLength={160}
                    autoComplete="off"
                    placeholder="아이디·닉네임·비고 검색"
                    value={term}
                    disabled={busy}
                    onChange={(event) => setTerm(event.target.value)}
                />
                <button data-piece="search-button" className="btn btn-primary" disabled={busy}>
                    검색
                </button>
                <button
                    type="button"
                    className="btn"
                    disabled={busy}
                    data-piece="reset-filter"
                    onClick={() => {
                        setTerm('');
                        onReset();
                    }}
                >
                    초기화
                </button>
            </form>
        </div>
    );
}

// 열 제목을 누르면 그 열로 정렬한다. 같은 열을 다시 누르면 방향이 바뀐다.
function MemberColumns({ sort, direction, busy, onSort }) {
    return (
        <div className="member-columns" role="group" aria-label="회원 목록 정렬">
            {Object.entries(columns).map(([key, label]) => {
                const selected = sort === key;
                const ascending = direction === 'asc';
                const state = ascending ? '오름차순' : '내림차순';
                return (
                    <button
                        type="button"
                        key={key}
                        disabled={busy}
                        data-sorted={selected}
                        aria-label={selected ? `${label}, ${state} 정렬 중` : `${label} 정렬`}
                        onClick={() => onSort(key)}
                    >
                        {label}
                        <span aria-hidden="true">
                            {!selected && '↕'}
                            {selected && (ascending ? '▲' : '▼')}
                        </span>
                    </button>
                );
            })}
        </div>
    );
}

export default function MemberManager() {
    const { fieldKeys, fields } = useAuth();
    const [memberId, setMemberId] = useState(null);
    const [filter, setFilter] = useState({});
    // 정렬 기준은 하나만 저장한다. 처음에는 정렬 없이 회원 번호순으로 보여 준다.
    const [order, setOrder] = useState({});
    const params = new URLSearchParams({ includeNote: '1', ...filter, ...order });
    const membersList = usePagedResource('/manager/users?' + params, fieldKeys);
    const roleList = useResource('/manager');
    const members = membersList.data?.users || [];
    const roles = roleList.data?.roles || [];
    const action = useAction();

    function filterMembers(status, term) {
        const q = term.trim();
        setMemberId(null);
        membersList.changePage(1);
        setFilter({ ...(status && { status }), ...(q && { q }) });
    }

    function sortMembers(sort) {
        const reverse = order.sort === sort && order.direction === 'asc';
        setMemberId(null);
        membersList.changePage(1);
        setOrder({ sort, direction: reverse ? 'desc' : 'asc' });
    }

    return (
        <section>
            <h3 data-piece="members-title">회원 승인·정지</h3>
            <MemberFilters
                status={filter.status || ''}
                busy={action.busy}
                onFilter={filterMembers}
                onReset={() => {
                    filterMembers('', '');
                    setOrder({});
                }}
            />
            <p role="status">{membersList.error || roleList.error || action.message}</p>
            {!membersList.error && (
                <div className="member-list">
                    <div className="member-picker">
                        <strong data-piece="member-list-title">회원 목록</strong>
                        <Pagination
                            list={membersList}
                            disabled={action.busy}
                            label="회원 목록 페이지"
                        />
                    </div>
                    <MemberColumns
                        sort={order.sort}
                        direction={order.direction}
                        busy={action.busy}
                        onSort={sortMembers}
                    />
                    {members.map((member) => {
                        const name = memberLabel(member, fields);
                        const expanded = member.id === memberId;
                        return (
                            <div className="member-item" key={member.id}>
                                <button
                                    type="button"
                                    className="member-name"
                                    aria-expanded={expanded}
                                    disabled={action.busy}
                                    onClick={() => setMemberId(expanded ? null : member.id)}
                                >
                                    <span>
                                        <strong>{name}</strong>
                                        {member.username && name !== member.username && (
                                            <small>{member.username}</small>
                                        )}
                                    </span>
                                    <span className="member-role">{member.roleName}</span>
                                    <span data-status={member.status}>{states[member.status]}</span>
                                    <span className="member-note-preview">{member.note}</span>
                                    <span>{expanded ? '닫기' : '관리'}</span>
                                </button>
                                {expanded && (
                                    <MemberDetails
                                        name={name}
                                        member={member}
                                        roles={roles}
                                        action={action}
                                        reload={membersList.reload}
                                        close={() => setMemberId(null)}
                                    />
                                )}
                            </div>
                        );
                    })}
                    {members.length === 0 && (
                        <ListState loading={!membersList.data}>
                            {membersList.data
                                ? '조건에 맞는 회원이 없습니다.'
                                : '회원 목록을 불러오는 중입니다.'}
                        </ListState>
                    )}
                </div>
            )}
            <RoleManager
                roles={roles}
                onChange={() => {
                    roleList.reload();
                    membersList.reload();
                }}
            />
        </section>
    );
}

function MemberNote({ name, member, action, reload }) {
    const saved = member.note || '';
    const [note, setNote] = useState(saved);
    const changed = note.trim() !== saved;
    return (
        <Form
            className="member-note"
            busy={action.busy}
            onSubmit={() =>
                action.run(
                    () => api('PUT', '/manager/users/' + member.id + '/note', { note }),
                    reload,
                )
            }
        >
            <label>
                비고 · 관리자 전용
                <textarea
                    aria-label={name + ' 비고'}
                    rows={3}
                    maxLength={500}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                />
            </label>
            <div>
                <small>{note.length} / 500</small>
                <button className={changed ? 'btn btn-primary' : 'btn'} disabled={!changed}>
                    비고 저장
                </button>
            </div>
        </Form>
    );
}

function MemberDetails({ name, member, roles, action, reload, close }) {
    const { user: currentUser, fields, fieldsReady, reloadAuth } = useAuth();
    function changeStatus(status) {
        return action.run(
            () => api('PATCH', `/manager/users/${member.id}/status`, { status }),
            reload,
        );
    }
    return (
        <div className="member-detail">
            <p className="member-identity">
                회원 번호 {member.id} · {member.roleName}
                {member.username &&
                    !fields?.some((field) => field.key === 'username' && field.enabled) &&
                    ' · 아이디: ' + member.username + ' (읽기 전용)'}
            </p>
            <Form
                className="manage-row"
                key={`profile-${member.id}:${JSON.stringify(fields)}:${JSON.stringify([member.username, member.nickname])}`}
                busy={action.busy || !fieldsReady}
                onSubmit={(form) =>
                    action.run(async () => {
                        const changes = profileChanges(form, member);
                        if (!Object.keys(changes).length)
                            return { message: '수정한 정보가 없습니다.' };
                        const result = await api('PATCH', `/manager/users/${member.id}`, changes);
                        reload();
                        if (member.id === currentUser.id) await reloadAuth();
                        return result;
                    })
                }
            >
                <MemberFields values={member} />
                <button className="btn btn-primary">회원정보 수정</button>
            </Form>
            <MemberNote
                key={member.note}
                name={name}
                member={member}
                action={action}
                reload={reload}
            />
            {member.isMaster && <p>마스터 계정은 역할 변경·정지·삭제를 할 수 없습니다.</p>}
            {member.id !== currentUser.id && !member.isMaster && (
                <MemberRole
                    key={`${member.id}:${member.roleId}`}
                    currentRoleId={member.roleId}
                    roles={roles}
                    busy={action.busy}
                    onSave={(roleId) =>
                        action.run(async () => {
                            const result = await api('PATCH', `/manager/users/${member.id}/role`, {
                                roleId,
                            });
                            reload();
                            return result;
                        })
                    }
                />
            )}
            {!member.isMaster && (
                <div className="account-actions">
                    {member.id !== currentUser.id && (
                        <>
                            {member.status !== 'active' && (
                                <button
                                    className="btn btn-primary"
                                    disabled={action.busy}
                                    onClick={() => changeStatus('active')}
                                >
                                    {member.status === 'pending' ? '가입 승인' : '정지 해제'}
                                </button>
                            )}
                            {member.status !== 'suspended' && (
                                <button
                                    className="btn btn-caution"
                                    disabled={action.busy}
                                    onClick={() => changeStatus('suspended')}
                                >
                                    정지
                                </button>
                            )}
                        </>
                    )}
                    <DeleteButton
                        key={`delete-${member.id}`}
                        disabled={action.busy || member.id === currentUser.id}
                        onDelete={() =>
                            action.run(async () => {
                                const result = await api('DELETE', `/manager/users/${member.id}`);
                                close();
                                reload();
                                return result;
                            })
                        }
                    >
                        회원 계정 삭제
                    </DeleteButton>
                </div>
            )}

            {member.status === 'active' && !member.canManage && (
                <StudentAccess key={member.id} student={member} />
            )}
        </div>
    );
}

function MemberRole({ currentRoleId, roles, busy, onSave }) {
    const current = String(currentRoleId);
    const [roleId, setRoleId] = useState(current);
    return (
        <Form className="manage-row" busy={busy} onSubmit={() => onSave(roleId)}>
            <Field
                label="회원 역할"
                as="select"
                name="roleId"
                value={roleId}
                onChange={(event) => setRoleId(event.target.value)}
            >
                {roles.map((role) => (
                    <option key={role.id} value={role.id}>
                        {role.name}
                    </option>
                ))}
            </Field>
            <button className="btn btn-primary" disabled={roleId === current}>
                역할 변경
            </button>
        </Form>
    );
}
