import { createContext, lazy, Suspense, useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useAuth } from './auth';
import { usePageContent, PageContent } from './page-content';
import { siteName } from './site-navigation';
import { guideContent } from '../../../shared/page-guides.mjs';
import './page-guides.css';
const PageEditor = lazy(() => import('./page-editor/PageEditor'));

export function canEditPage(user) {
    return Boolean(user?.canManage && user.role === 'admin');
}

// 편집 가능한 페이지만 헤더에 진입 버튼을 보낸다. 페이지를 떠나면 모드도 사라진다.
export const EditSlot = createContext(null);

export function PageEditSwitch({ active, disabled, disabledReason, onClick }) {
    const slot = useContext(EditSlot);
    if (!slot) return null;
    return createPortal(
        <AdminEditButton
            aria-pressed={active}
            disabled={disabled}
            title={
                disabled ? disabledReason || '열려 있는 영역 편집을 먼저 마쳐 주세요.' : undefined
            }
            onClick={onClick}
        >
            {active ? '페이지 편집 종료' : '페이지 편집'}
        </AdminEditButton>,
        slot,
    );
}

// 편집 진입 버튼은 각 화면에서 권한을 확인한 뒤에만 표시한다.
export function AdminEditButton({ children, className = '', ...props }) {
    return (
        <button type="button" className={`admin-edit ${className}`} {...props}>
            <span aria-hidden="true">
                <svg
                    width="15"
                    height="15"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                >
                    <path d="m3 13 10-10a2.8 2.8 0 0 1 4 4L7 17l-5 1zM11 5l4 4" />
                </svg>
                관리자
            </span>
            {children}
        </button>
    );
}

// 편집 권한이 있는 화면만 label을 넘긴다. 조회와 미리보기에서는 원래 요소만 남긴다.
export function EditRegion({ as: Tag = 'div', className = '', label, action, children, ...props }) {
    return (
        <Tag className={label ? `edit-region ${className}` : className || undefined} {...props}>
            {label && (
                <div className="edit-region-bar">
                    <strong>{label}</strong>
                    {action}
                </div>
            )}
            {children}
        </Tag>
    );
}

// slug가 있는 화면은 공통 안내 콘텐츠를 사용한다. 학원 업무 화면은 children으로 받는다.
export function Page({
    title,
    documentTitle,
    headingAction,
    slug,
    fallback,
    before,
    editGroup,
    message,
    children,
    className = '',
    // 홈에서는 다른 영역과 동일한 도구로 이 본문도 연다.
    homeEditor,
}) {
    const { user } = useAuth();
    const [mode, setMode] = useState(false);
    // 소개와 Q&A처럼 한 화면에 본문이 둘이어도 저장 대상은 한 곳만 선택한다.
    const [open, setOpen] = useState(null);
    const group = editGroup ?? { mode, open, setOpen };
    const primaryPage = !homeEditor && (!editGroup || Boolean(editGroup.toggle));
    const editing = homeEditor ? homeEditor.open : Boolean(slug && group.open === slug);
    const close = homeEditor ? homeEditor.close : () => group.setOpen(null);
    const [version, setVersion] = useState(0);
    const [notice, setNotice] = useState('');
    const { page, status } = usePageContent(slug, version);
    const { hash, key } = useLocation();
    // 소개 본문과 사진이 늦게 도착해도 #qna 등 연결된 위치를 유지한다.
    useEffect(() => {
        if (!hash || status === 'loading') return;
        const target = document.getElementById(hash.slice(1));
        if (!target) return;
        const scroll = () => target.scrollIntoView();
        scroll();
        const pending = new AbortController();
        for (const image of document.querySelectorAll('.page-intro img')) {
            if (!image.complete)
                image.addEventListener('load', scroll, { once: true, signal: pending.signal });
        }
        return () => pending.abort();
    }, [hash, key, status]);
    const heading = page?.title || title;
    const canEdit = Boolean(slug && canEditPage(user));
    const showTools = canEdit && group.mode && !group.open;
    const guide = guideContent(slug);
    useEffect(() => {
        if (primaryPage) document.title = (documentTitle || heading) + ' | ' + siteName;
    }, [heading, documentTitle, primaryPage]);
    useEffect(() => {
        setOpen(null);
        setMode(false);
        setNotice('');
    }, [slug, canEdit]);
    const html = page?.html ?? (status === 'loading' ? '' : guide);
    const content = html ? (
        <PageContent html={html} className={slug === 'info' ? 'academy-story' : ''} />
    ) : (
        !page && status !== 'loading' && fallback
    );
    return (
        <article
            className={`page-layout ${className}`}
            data-page={slug}
            data-guide={guide ? '' : undefined}
        >
            {canEdit && primaryPage && (
                <PageEditSwitch
                    active={group.mode}
                    disabled={!!group.open || group.saving || !!group.disabledReason}
                    disabledReason={group.disabledReason}
                    onClick={group.toggle ?? (() => setMode(!mode))}
                />
            )}
            {before?.(showTools)}
            <EditRegion
                className="page-intro"
                data-default={
                    !editing && ((!page && fallback && status !== 'loading') || guide)
                        ? ''
                        : undefined
                }
                label={
                    showTools &&
                    (slug === 'course-detail'
                        ? '모든 강좌 공통 안내'
                        : slug === 'lecture'
                          ? '모든 강의 공통 안내'
                          : '페이지 제목 · 안내 본문')
                }
                action={
                    <AdminEditButton
                        title="페이지 제목과 글·사진·자유 배치 편집"
                        onClick={() => {
                            setNotice('');
                            group.setOpen(slug);
                        }}
                    >
                        영역 편집
                    </AdminEditButton>
                }
            >
                {editing && canEdit ? (
                    <Suspense
                        fallback={
                            <>
                                <div className="page-heading">
                                    <h2>{heading}</h2>
                                </div>
                                {content}
                                <p role="status">편집 도구를 불러오는 중…</p>
                            </>
                        }
                    >
                        <PageEditor
                            key={slug}
                            slug={slug}
                            heading={heading}
                            fallback={content}
                            onClose={close}
                            onSaved={() => {
                                close();
                                setVersion((value) => value + 1);
                                setNotice('페이지를 저장했습니다.');
                            }}
                        />
                    </Suspense>
                ) : (
                    <>
                        <div className="page-heading">
                            <h2>{slug === 'course-detail' ? title : heading}</h2>
                            {headingAction}
                        </div>
                        {slug === 'course-detail' && page?.title && <strong>{page.title}</strong>}
                        <p role="status">{message || notice}</p>
                        {content}
                    </>
                )}
            </EditRegion>
            {children && (
                <div className="page-content">
                    {typeof children === 'function' ? children(group) : children}
                </div>
            )}
        </article>
    );
}

export function Field({ label, as: Control = 'input', children, ...props }) {
    return (
        <label className="field">
            {label}
            <Control {...props}>{children}</Control>
        </label>
    );
}

export function Form({ onSubmit, busy, children, ...props }) {
    return (
        <form
            {...props}
            onSubmit={(event) => {
                event.preventDefault();
                const form = event.currentTarget;
                onSubmit(new FormData(form, event.nativeEvent.submitter), form);
            }}
        >
            <fieldset disabled={busy}>{children}</fieldset>
        </form>
    );
}

// 목록이 비었거나 불러오는 중일 때 목록 자리에 보여 주는 안내 상자.
// loading을 넘기면 화면 읽기 프로그램에도 "불러오는 중"을 알린다(role="status").
export function ListState({ loading = false, children }) {
    return (
        <p className={loading ? 'list-state is-loading' : 'list-state'} role="status">
            {children}
        </p>
    );
}

export function Pagination({ list, label = '목록 페이지', disabled = false }) {
    if (list.page === 1 && !list.hasNext) return null;
    return (
        <nav aria-label={label} className="pagination">
            <button
                className="btn"
                type="button"
                disabled={disabled || list.page === 1}
                onClick={() => list.changePage(list.page - 1)}
            >
                이전
            </button>
            <span aria-current="page">{list.page}쪽</span>
            <button
                className="btn"
                type="button"
                disabled={disabled || !list.hasNext}
                onClick={() => list.changePage(list.page + 1)}
            >
                다음
            </button>
        </nav>
    );
}

export function DeleteButton({
    onDelete,
    children = '삭제',
    disabled,
    confirmLabel = '한 번 더 눌러 삭제',
}) {
    const [armed, setArmed] = useState(false);
    return (
        <button
            type="button"
            className={armed ? 'btn btn-confirm' : 'btn btn-danger'}
            disabled={disabled}
            onClick={async () => {
                if (!armed) return setArmed(true);
                await onDelete();
                setArmed(false);
            }}
        >
            {armed ? confirmLabel : children}
        </button>
    );
}
