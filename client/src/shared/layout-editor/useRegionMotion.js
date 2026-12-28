import { useLayoutEffect } from 'react';
import { sitePart } from './margins.mjs';
import './region-motion.css';

// 편집 중에는 원래 좌표를 유지한다. 미리보기와 실제 화면에서만 같은 효과를 사용한다.
export default function useRegionMotion(grid, layout, headerScroll, enabled) {
    useLayoutEffect(() => {
        const root = grid.current;
        if (!enabled || !root) return;
        const header = sitePart(root, 'header');
        const pinned = header && headerScroll && headerScroll !== 'flow';
        const host = root.parentElement;
        const regions = Array.from(root.children);
        const auto = regions.filter((node) => node.dataset.scroll === 'reveal');
        const sticky = regions.filter((node) => ['pin', 'reveal'].includes(node.dataset.scroll));
        const tools = host.querySelector('.home-tools');
        if (pinned) header.dataset.scroll = headerScroll;
        let previous = window.scrollY;

        // 도구 높이와 상단 메뉴 높이를 빼서 화면 상단에서 서로 가리지 않게 한다.
        function measure() {
            const top = pinned && !header.hasAttribute('data-away') ? header.offsetHeight : 0;
            host.style.setProperty('--home-header', top + 'px');
            const offset = top + (tools?.offsetHeight ?? 0);
            root.style.setProperty('--home-offset', offset + 'px');
            for (const node of sticky) {
                const gap = parseInt(node.style.getPropertyValue('--pin-gap')) || 0;
                node.toggleAttribute(
                    'data-too-tall',
                    node.offsetHeight + offset + gap >= window.innerHeight,
                );
            }
        }
        function scroll() {
            const y = Math.max(0, window.scrollY);
            if (Math.abs(y - previous) < 5 && y > 0) return;
            const down = y > previous;
            previous = y;
            if (pinned && headerScroll === 'reveal') {
                const hide = down && y > header.offsetHeight && !header.matches(':focus-within');
                if (hide !== header.hasAttribute('data-away')) {
                    header.toggleAttribute('data-away', hide);
                    measure();
                }
            }
            for (const node of auto) {
                const atTop =
                    node.getBoundingClientRect().top <= parseFloat(getComputedStyle(node).top) + 1;
                node.toggleAttribute(
                    'data-away',
                    down && atTop && !node.hasAttribute('data-too-tall'),
                );
            }
        }
        const observer = new ResizeObserver(measure);
        if (pinned) observer.observe(header);
        if (tools) observer.observe(tools);
        sticky.forEach((node) => observer.observe(node));
        measure();
        window.addEventListener('resize', measure);
        if (auto.length || headerScroll === 'reveal')
            window.addEventListener('scroll', scroll, { passive: true });

        const entering = new IntersectionObserver((entries) => {
            for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                entry.target.setAttribute('data-entered', '');
                entering.unobserve(entry.target);
            }
        });
        for (const node of regions) {
            if (node.dataset.effect && node.dataset.effect !== 'none') entering.observe(node);
        }
        return () => {
            entering.disconnect();
            observer.disconnect();
            window.removeEventListener('resize', measure);
            window.removeEventListener('scroll', scroll);
            host.style.removeProperty('--home-header');
            root.style.removeProperty('--home-offset');
            if (pinned) {
                delete header.dataset.scroll;
                delete header.dataset.away;
            }
            regions.forEach((node) => {
                delete node.dataset.away;
                delete node.dataset.tooTall;
                delete node.dataset.entered;
            });
        };
    }, [grid, layout, headerScroll, enabled]);
}
