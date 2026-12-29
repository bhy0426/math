import { useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from './auth';
import { api } from './api';
import { searchHref } from './site-navigation';
import { categories, Match, resultHref, searchPath, useIntroMatches } from './search-results';
import searchIcon from '../assets/site/search.svg';
import './site-search.css';

// 입력 중에는 기다리고, 검색어가 바뀌거나 창이 닫히면 이전 요청도 취소한다.
function usePreview(term) {
    const [preview, setPreview] = useState(null);
    useEffect(() => {
        setPreview(null);
        if (!term) return;
        const controller = new AbortController();
        const { signal } = controller;
        const timer = setTimeout(async () => {
            setPreview({ term, loading: true });
            try {
                const data = await api('GET', searchPath(term), undefined, { signal });
                if (!signal.aborted) setPreview({ term, data });
            } catch {
                if (!signal.aborted) setPreview({ term, error: true });
            }
        }, 300);
        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [term]);
    return preview?.term === term ? preview : null;
}

function suggestionRows(term, links, data) {
    const rows = links.map((link) => ({ ...link, label: '바로가기', key: link.to }));
    for (const [kind, category] of Object.entries(categories)) {
        const items = data?.[kind]?.items ?? [];
        items.forEach((row, index) => {
            const details = row.course
                ? row.course.title + ' · ' + row.position + '강'
                : row.teacher;
            rows.push({
                key: kind + index,
                label: category.label,
                title: row.title,
                detail: row.id ? details : [details, '로그인 후 확인'].filter(Boolean).join(' · '),
                to: resultHref(kind, row, term),
            });
        });
    }
    return rows;
}

export default function SiteSearch({ initialTerm, preview: inEditor = false }) {
    const navigate = useNavigate();
    const { loading } = useAuth();
    const listId = useId();
    const list = useRef(null);
    const [value, setValue] = useState(initialTerm);
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(null);
    const term = value.trim();
    const query = open && !loading ? term : '';
    const preview = usePreview(query);
    const links = useIntroMatches(query);
    const rows = suggestionRows(term, links, preview?.data);
    const count = rows.length;
    rows.push({ key: 'all', to: searchHref(term), title: '‘' + term + '’ 전체보기' });
    const index = rows.findIndex((row) => row.key === active);
    const expanded = Boolean(preview);

    useEffect(() => {
        if (index >= 0) list.current?.children[index]?.scrollIntoView({ block: 'nearest' });
    }, [index]);

    function close() {
        setOpen(false);
        setActive(null);
    }

    function onKeyDown(event) {
        if (event.nativeEvent.isComposing || event.keyCode === 229) return;
        if (event.key === 'Escape' && open) {
            event.preventDefault();
            event.stopPropagation();
            close();
        }
        if (!expanded) return;
        if (event.key === 'Enter' && index >= 0) {
            event.preventDefault();
            navigate(rows[index].to);
        }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const next =
                event.key === 'ArrowDown' ? index + 1 : (index < 0 ? rows.length : index) - 1;
            setActive(rows[(next + rows.length) % rows.length].key);
        }
    }

    function submit(event) {
        event.preventDefault();
        if (!term && !initialTerm) return event.currentTarget.elements.q.focus();
        navigate(searchHref(term));
    }

    let message = '';
    if (preview?.loading) message = '검색 중…';
    else if (preview?.error)
        message = '미리보기를 불러오지 못했어요. 전체보기에서 다시 검색해 주세요.';
    else if (!count) message = '일치하는 결과가 없어요. 다른 검색어를 입력해 보세요.';

    return (
        <form
            className="site-search"
            data-piece="search"
            inert={inEditor}
            role="search"
            onSubmit={submit}
            onBlur={(event) => {
                if (!list.current?.contains(event.relatedTarget)) close();
            }}
        >
            <input
                name="q"
                type="search"
                role="combobox"
                aria-label="통합 검색"
                placeholder="통합 검색"
                maxLength={160}
                autoComplete="off"
                aria-autocomplete="list"
                aria-expanded={expanded}
                aria-controls={expanded ? listId : undefined}
                aria-activedescendant={expanded && index >= 0 ? listId + index : undefined}
                value={value}
                onChange={(event) => {
                    setValue(event.target.value);
                    setActive(null);
                    setOpen(true);
                }}
                onFocus={() => setOpen(true)}
                onClick={() => setOpen(true)}
                onKeyDown={onKeyDown}
            />
            <button aria-label="통합 검색 실행">
                <img src={searchIcon} alt="" />
            </button>
            {expanded && (
                <div className="search-preview">
                    {message && (
                        <div className="preview-note" aria-live="polite">
                            {message}
                        </div>
                    )}
                    <div ref={list} role="listbox" id={listId} aria-label="통합 검색 미리보기">
                        {rows.map((row, i) => (
                            <Link
                                key={row.key}
                                id={listId + i}
                                to={row.to}
                                role="option"
                                aria-selected={i === index}
                                tabIndex={-1}
                                onMouseDown={(event) => event.preventDefault()}
                            >
                                {row.key === 'all' ? (
                                    <strong>{row.title}</strong>
                                ) : (
                                    <>
                                        <span className="preview-kind">{row.label}</span>
                                        <span className="preview-text">
                                            <strong>
                                                <Match text={row.title} term={term} />
                                            </strong>
                                            {row.detail && (
                                                <small>
                                                    <Match text={row.detail} term={term} />
                                                </small>
                                            )}
                                        </span>
                                    </>
                                )}
                            </Link>
                        ))}
                    </div>
                </div>
            )}
        </form>
    );
}
