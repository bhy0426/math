import { createContext, lazy, Suspense, useContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import { useAuth } from './auth';
import { usePageContent, PageContent } from './page-content';
import { siteName } from './site-navigation';
import HelpTip from './HelpTip';
import newsArt from '../assets/site/news.svg';
import mailArt from '../assets/site/letters.svg';
import questionArt from '../assets/site/qna.svg';

const guideArt = { boards: newsArt, inbox: mailArt, qna: questionArt };
import { guideContent, pageGuides } from '../../../shared/page-guides.mjs';
import './page-guides.css';
import PageLayout from './layout-editor/PageLayout';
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
export function Page(props) {
    if (!props.slug || props.homeEditor) return <PageIntro {...props} />;
    return <PageLayout {...props} />;
}

export function PageIntro({
    title,
    documentTitle,
    headingAction,
    slug,
    fallback,
    message,
    children,
    className = '',
    homeEditor,
    primaryPage = !homeEditor,
}) {
    const { user } = useAuth();
    const editing = homeEditor?.open;
    const replaced = homeEditor?.replace && !editing;
    const close = homeEditor?.close;
    const [version, setVersion] = useState(0);
    const [notice, setNotice] = useState('');
    const { page, status } = usePageContent(slug, version);
    const { hash, key } = useLocation();
    // 소개 본문과 사진이 늦게 도착해도 주소의 # 위치를 유지한다.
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
    const guide = guideContent(slug);
    const info = pageGuides[slug];
    useEffect(() => {
        if (primaryPage) document.title = (documentTitle || heading) + ' | ' + siteName;
    }, [heading, documentTitle, primaryPage]);
    useEffect(() => {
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
            data-guide={info ? '' : undefined}
        >
            <EditRegion
                className="page-intro"
                data-default={
                    !editing && ((!page && fallback && status !== 'loading') || info)
                        ? ''
                        : undefined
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
                        {!replaced && guideArt[slug] && (
                            <img
                                className="guide-art"
                                data-piece="guide-art"
                                alt=""
                                src={guideArt[slug]}
                            />
                        )}
                        <div className="page-heading">
                            {(!replaced || slug === 'course-detail') && (
                                <h2 data-piece={slug === 'course-detail' ? undefined : 'heading'}>
                                    {slug === 'course-detail' ? title : heading}
                                </h2>
                            )}
                            {!replaced && info?.help && (
                                <HelpTip piece="guide-help" label={heading} link={info.link}>
                                    {info.help}
                                </HelpTip>
                            )}
                            {headingAction}
                        </div>
                        {!replaced && slug === 'course-detail' && page?.title && (
                            <strong>{page.title}</strong>
                        )}
                        <p role="status">{message || notice}</p>
                        {!replaced && content}
                    </>
                )}
            </EditRegion>
            {children && <div className="page-content">{children}</div>}
        </article>
    );
}

export function Field({ label, piece, as: Control = 'input', children, ...props }) {
    return (
        <label className="field">
            {piece ? (
                <span data-piece={piece} data-field-label="">
                    {label}
                </span>
            ) : (
                label
            )}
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
    piece,
    onDelete,
    children = '삭제',
    disabled,
    confirmLabel = '한 번 더 눌러 삭제',
}) {
    const [armed, setArmed] = useState(false);
    return (
        <button
            type="button"
            data-piece={armed ? undefined : piece}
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
