import { useLayoutEffect } from 'react';
import { editorCommand } from '../editor-keys.mjs';
import { placementFor, studyDefaults, blockDefaults } from '../../../../shared/site-objects.mjs';

// 메인 도구와 전역 도구가 동시에 떠 있어도 마지막에 조작한 쪽만 명령을 받는다.
export default function GlobalCommands({ workspace: w }) {
    const { owner, clipboard, copy, insert } = w;
    const { menu, item, selected, screen, sections, interactive } = w;
    const objects = sections.objects ?? {};
    const blocks = objects.blocks ?? [];
    const study = selected === 'study';
    const canAdd = blocks.length < 8;
    useLayoutEffect(() => {
        if (w.dialog) owner.current = 'global';
    }, [w.dialog]);
    function remove() {
        if (!item) return;
        const pages = item.pages.filter((p) => p !== screen);
        const positions = { ...item.positions };
        delete positions[screen];
        const reduced = {
            ...objects,
            blocks: blocks.flatMap((b) =>
                b.id !== selected ? [b] : pages.length ? [{ ...b, pages, positions }] : [],
            ),
        };
        if (study) reduced.study = { ...(objects.study ?? studyDefaults), pages, positions };
        w.change({ ...sections, objects: reduced });
    }
    function run(command) {
        menu.close();
        if (command === 'save') return w.save();
        if (command === 'undo' || command === 'redo') return w[command]?.();
        if (command === 'paste') return insert(clipboard);
        if (!item) return;
        if (command === 'delete') return remove();
        if (study) return;
        const source = structuredClone({
            ...item,
            place: placementFor(
                w.display.blocks.find((b) => b.id === selected),
                screen,
            ),
        });
        if (command === 'duplicate') return insert(source);
        if (command === 'copy' || command === 'cut') copy(source);
        if (command === 'cut') remove();
    }
    useLayoutEffect(() => {
        function track(e) {
            const target = e.target;
            if (target.closest('dialog,.region-menu')) return;
            if (target.closest('.global-grip,.global-bar')) owner.current = 'global';
            else if (target.closest('.site-surface .canvas-stage')) owner.current = 'surface';
            else owner.current = 'page';
        }
        function keys(e) {
            if (
                !interactive ||
                document.querySelector('dialog[open],[aria-modal=true]') ||
                owner.current === 'page'
            )
                return;
            const command = editorCommand(e);
            if (!command) return;
            if (owner.current === 'surface' && !['undo', 'redo', 'save'].includes(command)) {
                // 상자 편집기가 직접 처리한다. 포커스가 사라졌을 때 본문으로 전달하지 않는다.
                if (!e.target.closest('.canvas-stage,.region-menu')) e.preventDefault();
                return;
            }
            e.preventDefault();
            e.stopImmediatePropagation();
            if (!e.repeat || ['undo', 'redo'].includes(command)) run(command);
        }
        window.addEventListener('pointerdown', track, true);
        window.addEventListener('focusin', track, true);
        window.addEventListener('keydown', keys, true);
        return () => {
            window.removeEventListener('pointerdown', track, true);
            window.removeEventListener('focusin', track, true);
            window.removeEventListener('keydown', keys, true);
        };
    });
    if (!interactive || !item) return null;
    return menu.render(item.name, [
        ['edit', () => w.edit(selected), '객체 편집'],
        ['undo', w.undo],
        ['redo', w.redo],
        [
            'scope',
            () => w.select(selected, !w.local),
            w.local ? '공통 위치 편집' : '이 페이지만 편집',
        ],
        w.custom && ['restore', () => w.place(selected, null), '공통 위치로 복원'],
        [
            'default',
            () => w.place(selected, (study ? studyDefaults : blockDefaults).place),
            '기본 위치',
        ],
        !study && ['copy', () => run('copy')],
        !study && ['cut', () => run('cut')],
        ['paste', clipboard && canAdd && (() => run('paste'))],
        !study && ['duplicate', canAdd && (() => run('duplicate'))],
        ['delete', remove, '이 페이지에서 제거'],
        ['save', w.dirty && w.save, '전역 저장'],
    ]);
}
