const commands = { z: 'undo', y: 'redo', c: 'copy', v: 'paste', d: 'duplicate', x: 'cut' };

// 입력 중에는 브라우저와 구텐베르크의 글 편집 단축키를 그대로 둔다.
export function editorCommand(event) {
    const { target, ctrlKey, metaKey, shiftKey } = event;
    if (
        event.defaultPrevented ||
        event.altKey ||
        event.isComposing ||
        event.nativeEvent?.isComposing ||
        event.keyCode === 229 ||
        target?.closest?.(
            'dialog:not([data-popup-editor]):not([data-editor-shortcuts]), [role="dialog"], [role="alertdialog"], [role="menu"]:not([data-editor-shortcuts])',
        )
    )
        return null;
    // 한글 입력 상태에서 key가 'ㅊ'처럼 전달되면 같은 물리 키의 영문자를 쓴다.
    const hangul = /^[ㄱ-ㅎㅏ-ㅣ]$/.test(event.key) && event.code?.startsWith('Key');
    const key = hangul ? event.code.slice(3).toLowerCase() : event.key?.toLowerCase();
    const modifier = ctrlKey || metaKey;
    if (modifier && !shiftKey && key === 's') return 'save';
    if (target?.isContentEditable || target?.closest?.('input, textarea, select')) return null;
    if (!modifier) return key === 'delete' && !shiftKey ? 'delete' : null;
    if (shiftKey) return key === 'z' ? 'redo' : null;
    return Object.hasOwn(commands, key) ? commands[key] : null;
}

// 실제 버튼을 눌러 유효성 검사와 저장 조건을 공유한다. 화면에 있는 단계의 버튼만 연결된다.
export function listenEditorSave(button) {
    function handle(event) {
        if (event.target.closest?.('dialog') || !button.current || editorCommand(event) !== 'save')
            return;
        event.preventDefault();
        event.stopPropagation();
        if (event.repeat || document.querySelector('dialog[open], [aria-modal="true"]')) return;
        // 크기·회전·이름 입력칸은 포커스가 나갈 때 값을 반영한다.
        if (event.target.matches?.('input[type="number"], [data-commit-on-save]'))
            event.target.blur();
        requestAnimationFrame(() => button.current?.click());
    }
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
}
