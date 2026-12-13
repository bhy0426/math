import { useState } from 'react';

// 드래그는 시작 전의 상태 하나만 기록한다. 새 변경이 생기면 이후 기록은 비운다.
export default function useEditHistory(current, restore) {
    const [past, setPast] = useState([]);
    const [future, setFuture] = useState([]);
    function remember(snapshot) {
        setPast((items) => [...items.slice(-39), snapshot]);
        setFuture([]);
    }
    function back() {
        setFuture([...future, current]);
        setPast(past.slice(0, -1));
        restore(past.at(-1));
    }
    function forward() {
        setPast([...past, current]);
        setFuture(future.slice(0, -1));
        restore(future.at(-1));
    }
    function reset() {
        setPast([]);
        setFuture([]);
    }
    return {
        remember,
        undo: past.length ? back : null,
        redo: future.length ? forward : null,
        reset,
    };
}
