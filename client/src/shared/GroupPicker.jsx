import { useId, useState } from 'react';
import './group-picker.css';

// 그룹 관리, 수신 대상, 영역 공개 범위에서 같은 ID 배열을 사용한다.
export default function GroupPicker({
    groups = [],
    value = [],
    onChange,
    multiple = true,
    disabled = false,
    label = '그룹 선택',
}) {
    const name = useId();
    const [query, setQuery] = useState('');
    const selected = new Set(value);
    const keyword = query.trim().toLowerCase();
    const visible = groups.filter((group) => group.name.toLowerCase().includes(keyword));
    const names = new Map(groups.map((group) => [group.id, group.name]));
    const available = value.filter((id) => names.has(id));
    const missing = value.length - available.length;
    const summary = multiple
        ? `${available.length}개 선택`
        : (names.get(value[0]) ?? '한 그룹 선택');

    function choose(id) {
        if (!multiple) {
            setQuery('');
            onChange([id]);
        } else {
            onChange(selected.has(id) ? value.filter((key) => key !== id) : [...value, id]);
        }
    }

    return (
        <fieldset className="group-picker" disabled={disabled}>
            <legend>{label}</legend>
            <div className="group-picker-top">
                <small aria-live="polite">
                    {summary} · 전체 {groups.length}개
                </small>
                {value.length > 0 && (
                    <button type="button" onClick={() => onChange([])}>
                        선택 해제
                    </button>
                )}
            </div>
            {(groups.length > 6 || query) && (
                <input
                    type="search"
                    aria-label={label + ' 검색'}
                    placeholder="그룹 이름 검색"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter') event.preventDefault();
                    }}
                />
            )}
            {missing > 0 && (
                <button
                    className="btn btn-caution group-picker-missing"
                    type="button"
                    onClick={() => onChange(available)}
                >
                    목록에 없는 그룹 {missing}개 제외
                </button>
            )}
            {visible.length ? (
                <div className="group-picker-list">
                    {visible.map((group) => (
                        <label key={group.id}>
                            <input
                                type={multiple ? 'checkbox' : 'radio'}
                                name={name}
                                value={group.id}
                                checked={selected.has(group.id)}
                                onChange={() => choose(group.id)}
                            />
                            <span>{group.name}</span>
                            {group.memberIds && <small>{group.memberIds.length}명</small>}
                        </label>
                    ))}
                </div>
            ) : (
                <small role="status">
                    {groups.length ? '검색 결과가 없습니다.' : '등록된 그룹이 없습니다.'}
                </small>
            )}
        </fieldset>
    );
}
