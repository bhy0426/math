import { ruleLimit, refFor } from '../../../../shared/object-rules.mjs';
import { editRule, isRequired } from './conditions.mjs';
import './conditions.css';

function label(box, i) {
    return (
        i +
        1 +
        '. ' +
        (box.caption || (box.kind === 'image' ? '사진 · ' + box.alt : box.text)).slice(0, 28)
    );
}

export default function ConditionTools({ boxes, selected, apply }) {
    if (selected.length !== 1)
        return (
            <p className="tool-empty" role="status">
                조건을 시작할 객체를 하나 선택하세요.
            </p>
        );
    const source = selected[0],
        box = boxes[source],
        rules = box.rules || [];
    const options = (event, index) =>
        boxes
            .map((b, i) => ({ title: label(b, i), id: refFor(b), i }))
            .filter(
                (o) =>
                    o.i !== source &&
                    !isRequired(boxes[o.i]) &&
                    !rules.some((r, j) => index !== j && r.event === event && o.id === r.target),
            );
    const incoming = (id) =>
        boxes.flatMap((b) => b.rules || []).filter((r) => id && r.target === id);
    function change(index, rule, target) {
        apply(editRule(boxes, source, index, rule, target));
    }
    const next = ['click', 'hover'].find((e) => options(e).length);
    return (
        <div className="condition-tools">
            <div className="condition-heading">
                <strong>{label(box, source)}</strong>
                <button
                    type="button"
                    disabled={!next || rules.length >= ruleLimit}
                    onClick={() =>
                        change(rules.length, { event: next, effect: 'show' }, options(next)[0].i)
                    }
                >
                    ＋ 조건 추가
                </button>
            </div>
            {rules.map((rule, j) => {
                const targets = options(rule.event, j);
                const dest = targets.find((o) => o.id === rule.target);
                const target = dest && boxes[dest.i];
                const patch = (values) => change(j, { ...rule, ...values });
                return (
                    <div className="condition-row" key={j}>
                        <select
                            aria-label="실행 조건"
                            value={rule.event}
                            onChange={(e) => patch({ event: e.target.value })}
                        >
                            {['click', 'hover'].map((event) => (
                                <option
                                    key={event}
                                    value={event}
                                    disabled={rules.some(
                                        (r, i) =>
                                            j !== i &&
                                            r.target === rule.target &&
                                            r.event === event,
                                    )}
                                >
                                    {event === 'click' ? '클릭할 때' : '마우스를 올릴 때'}
                                </option>
                            ))}
                        </select>
                        <select
                            className="rule-target"
                            aria-label="대상 객체"
                            value={dest?.i ?? ''}
                            onChange={(e) => change(j, rule, Number(e.target.value))}
                        >
                            {!dest && (
                                <option value="" disabled>
                                    현재 화면에 없는 대상
                                </option>
                            )}
                            {targets.map((o) => (
                                <option key={o.i} value={o.i}>
                                    {o.title}
                                </option>
                            ))}
                        </select>
                        <select
                            aria-label="대상 동작"
                            value={rule.effect}
                            onChange={(e) => patch({ effect: e.target.value })}
                        >
                            <option value="show">표시</option>
                            <option value="hide">숨김</option>
                            <option value="toggle">표시 전환</option>
                        </select>
                        {target && (
                            <label>
                                <input
                                    type="checkbox"
                                    checked={
                                        target.startHidden ??
                                        incoming(rule.target).some((r) => r.effect === 'show')
                                    }
                                    onChange={(e) =>
                                        apply(
                                            boxes.map((b, i) =>
                                                i === dest.i
                                                    ? { ...b, startHidden: e.target.checked }
                                                    : b,
                                            ),
                                        )
                                    }
                                />
                                처음 숨김
                            </label>
                        )}
                        <button
                            type="button"
                            aria-label="조건 삭제"
                            onClick={() => change(j, null)}
                        >
                            삭제
                        </button>
                    </div>
                );
            })}
            <small>
                {boxes.length < 2
                    ? '다른 글이나 사진을 추가하면 조건을 연결할 수 있습니다.'
                    : rules.length
                      ? '편집 중에는 모두 보입니다. 미리보기에서 동작을 확인하세요.'
                      : '다른 객체를 표시하거나 숨길 수 있습니다.'}
                {rules.some((r) => r.event === 'click') &&
                    (box.link || box.kind === 'button') &&
                    ' 기존 버튼과 링크도 함께 실행됩니다.'}
            </small>
        </div>
    );
}
