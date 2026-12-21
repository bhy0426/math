import { useAuth } from '../../shared/auth';
import { memberLabel } from '../../shared/memberLabel.mjs';

export default function StudentChecklist({
    label,
    students,
    selectedIds,
    onChange,
    disabled,
    toggleAll,
    allSelected,
}) {
    const { fields } = useAuth();
    const selected = new Set(selectedIds);
    const checkedCount = students.filter((student) => selected.has(student.id)).length;
    const allChecked = allSelected ?? checkedCount === students.length;
    return (
        <fieldset className="selection-list" disabled={disabled}>
            <legend>
                {label}{' '}
                <span>
                    {checkedCount}/{students.length}명 선택
                </span>
            </legend>
            {students.length === 0 ? (
                <p>선택할 학생이 없습니다.</p>
            ) : (
                <button
                    className="btn"
                    type="button"
                    onClick={() =>
                        toggleAll
                            ? toggleAll()
                            : onChange(allChecked ? [] : students.map((student) => student.id))
                    }
                >
                    {allChecked ? '전체 해제' : '전체 선택'}
                </button>
            )}
            <div className="selection-grid">
                {students.map((student) => {
                    const name = memberLabel(student, fields);
                    return (
                        <label key={student.id}>
                            <input
                                type="checkbox"
                                checked={selected.has(student.id)}
                                onChange={(event) =>
                                    onChange(
                                        event.target.checked
                                            ? [...selectedIds, student.id]
                                            : selectedIds.filter((id) => id !== student.id),
                                    )
                                }
                            />{' '}
                            {name}
                            {student.status === 'suspended' && ' · 정지'}
                            {student.status === 'pending' && ' · 승인 대기'}
                            {student.canManage && ' · 관리자'}
                        </label>
                    );
                })}
            </div>
        </fieldset>
    );
}
