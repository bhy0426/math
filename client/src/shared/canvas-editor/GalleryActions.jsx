import { createContext, useContext, useState, useLayoutEffect, useMemo, useRef } from 'react';
import { canvasTarget } from '../../../../shared/banner-links.mjs';

// 한 영역 안의 사진만 넘긴다. 사본도 원본과 진행 위치를 공유하지 않는다.
export const GalleryActions = createContext(null);
export function useGalleryScope(source, boxes) {
    const handler = useRef(null);
    const hasSlides = !!boxes?.some((b) => b.slides?.length);
    return useMemo(() => {
        const local = new Set();
        const label = source === 'profile' ? '사진' : source === 'banners' ? '배너' : null;
        return {
            label: label || (hasSlides ? '사진' : null),
            native: !!label,
            hasSlides,
            run(action) {
                const step = action.endsWith('previous') ? -1 : 1;
                if (label && !action.startsWith('group-')) handler.current?.(step);
                else local.forEach((fn) => fn(step));
            },
            register(fn) {
                handler.current = fn;
                return () => {
                    if (handler.current === fn) handler.current = null;
                };
            },
            subscribe(fn) {
                local.add(fn);
                return () => local.delete(fn);
            },
        };
    }, [source, hasSlides]);
}
export function usePhotoStep(box, controls) {
    const gallery = useContext(GalleryActions);
    const [index, setIndex] = useState(0);
    const count = box.slides?.length || 0;
    useLayoutEffect(() => {
        setIndex(0);
        if (controls || !count) return;
        return gallery?.subscribe((step) => setIndex((n) => (n + step + count + 1) % (count + 1)));
    }, [gallery, count, box.image, box.slides, !!controls]);
    return (!controls && index && box.slides?.[index - 1]) || box;
}
export function useGalleryHandler(move) {
    const scope = useContext(GalleryActions);
    useLayoutEffect(() => scope?.register(move), [scope, move]);
}
export function activationProps(link, scope, label) {
    if (!link || (link.action && !scope.label)) return {};
    function activate(e) {
        const { target, currentTarget } = e;
        if (e.defaultPrevented || !currentTarget.contains(target)) return;
        if (
            e.type === 'keydown' &&
            (currentTarget !== target || !['Enter', ' '].includes(e.key) || e.repeat)
        )
            return;
        const child = target.closest(
            'a,button,form,label,input,textarea,select,video,audio,iframe,summary,details,[contenteditable=true],[tabindex],[role=button],[role=link],[data-own-click]',
        );
        if (child && child !== currentTarget && currentTarget.contains(child)) return;
        if (window.getSelection()?.isCollapsed === false) return;
        e.preventDefault();
        if (link.action) return scope.run(link.action);
        const href = canvasTarget(link.to);
        if (link.newTab || e.ctrlKey || e.metaKey)
            window.open(href, '_blank', 'noopener,noreferrer');
        else window.location.assign(href);
    }
    return {
        tabIndex: 0,
        'aria-label': label,
        role: 'group',
        'data-area-action': link.action || 'link',
        onClick: activate,
        onKeyDown: activate,
    };
}
