import { createContext, useContext, useState } from 'react';
import { useAuth } from '../auth';
import { Page, canEditPage } from '../components';
import useEditHistory from '../useEditHistory';
import { LayoutConfig, useLayoutConfig } from './useLayoutState';
import useLayoutDocument from './useLayoutDocument';
import SaveReview from './SaveReview';
import ActionTools from './ActionTools';
import './regions.css';
import './action-page.css';

const Placement = createContext(null);

// 동작은 화면이 전달하고 문서에는 허용된 버튼의 표시 여부와 위치만 저장한다.
export default function ActionPage({
    action,
    registration,
    onActivate,
    actionLabel,
    disabledReason,
    ...page
}) {
    const { user } = useAuth();
    if (!user?.canManage) return <Page {...page} />;
    const config = {
        ...action,
        units: [[action.label, 'button']],
        summary: (_, { button }) =>
            !button
                ? '버튼 없음'
                : action.slots[button.slot] +
                  (button.slot === 'toolbar' ? '' : ' · ' + button.x + '%'),
    };
    return (
        <LayoutConfig.Provider value={config}>
            <ManagedPage
                key={action.slug + ':' + user.id}
                disabledReason={disabledReason}
                page={page}
                user={user}
                registration={registration}
                onActivate={onActivate}
                actionLabel={actionLabel}
            />
        </LayoutConfig.Provider>
    );
}

function ManagedPage({ page, user, registration, onActivate, actionLabel, disabledReason }) {
    const config = useLayoutConfig();
    const { current, error, reload, saving, saveSections, review } = useLayoutDocument(user);
    const [mode, setMode] = useState(false);
    const [open, setOpen] = useState(null);
    const [form, setForm] = useState(false);
    const [draft, setDraft] = useState(null);
    const [target, setTarget] = useState(null);
    const [message, setMessage] = useState('');
    const history = useEditHistory(draft, (previous) => {
        setMessage('');
        setDraft(previous);
    });
    const editing = canEditPage(user) && mode && !open;
    const base = current?.sections ?? config.initial;
    const button = (draft ?? base).button;
    const changed = JSON.stringify(button) !== JSON.stringify(base.button);

    function update(next) {
        if (saving || JSON.stringify(next) === JSON.stringify(button)) return;
        history.remember(draft);
        setDraft({ button: next });
        setMessage('');
    }

    function reset() {
        setDraft(null);
        history.reset();
        setTarget(null);
        setMessage('');
    }

    function toggle() {
        if (changed && !window.confirm('저장하지 않은 버튼 배치를 취소할까요?')) return;
        reset();
        setMode(!mode);
    }

    async function save() {
        if (!changed || saving || !current) return;
        try {
            const result = await saveSections(draft);
            if (!result) return;
            reset();
            setMessage(result.loaded ? '최신 배치를 불러왔습니다.' : '버튼 배치를 저장했습니다.');
        } catch (reason) {
            setMessage(reason.message);
        }
    }

    function editContent(slug) {
        if (slug && (saving || changed)) {
            setMessage('먼저 버튼 배치를 저장하거나 변경을 취소해 주세요.');
            return;
        }
        setOpen(slug);
    }

    const group = { mode, open, setOpen: editContent, toggle, saving, disabledReason };
    // 강좌·영상은 등록 창을 열고, 공지·답변은 기존 입력 폼으로 이동한다.
    const activate = onActivate ?? (registration && (() => setForm(true)));
    const placement = {
        mode,
        editing: editing && Boolean(current),
        button,
        update,
        target,
        setTarget,
        saving,
        register: !mode && !disabledReason && current ? activate : null,
        dialog: Boolean(registration),
        label: !mode && actionLabel ? actionLabel : config.label,
    };
    const tools = editing && (
        <ActionTools
            {...{ button, changed, history, update, reset, save, saving, message }}
            ready={!!current}
            error={error}
            reload={reload}
        />
    );
    // 소개 안의 Q&A처럼 본문 일부만 배치 대상인 경우 화면이 경계 위치를 정한다.
    const renderContent = typeof page.children === 'function';
    return (
        <Placement.Provider value={placement}>
            <Page
                {...page}
                editGroup={group}
                before={() => (
                    <>
                        {tools}
                        {!renderContent && <ActionSlot name="top" />}
                    </>
                )}
            >
                {renderContent
                    ? page.children({ mode, open, setOpen: editContent })
                    : page.children}
                {!renderContent && <ActionSlot name="bottom" />}
                {form && registration?.(() => setForm(false))}
            </Page>
            {review && <SaveReview review={review} />}
        </Placement.Provider>
    );
}

// 긴 목록 아래에 있는 입력칸도 화면 끝에 걸리지 않게 보여 준다.
export function focusActionField(field) {
    if (!field) return;
    field.focus({ preventScroll: true });
    field.scrollIntoView({ block: 'center', inline: 'nearest' });
}

// 배치를 바꾸는 동안 업무 폼은 값을 유지하고 클릭·키보드 입력만 막는다.
export function ActionBody({ as: Tag = 'div', ...props }) {
    const placement = useContext(Placement);
    return (
        <>
            <ActionSlot name="content" />
            <Tag {...props} inert={placement?.mode} />
        </>
    );
}

// 목록 길이가 달라져도 등록 버튼이 강의나 페이지 번호를 가리지 않게 행을 기준으로 놓는다.
export function ActionSlot({ name, children }) {
    const placement = useContext(Placement);
    return (
        <>
            {placement && <ActionPosition name={name} placement={placement} />}
            {!placement?.mode && children}
        </>
    );
}

function ActionPosition({ name, placement }) {
    const config = useLayoutConfig();
    const { editing, button, target, setTarget, update, saving, register, label, dialog } =
        placement;
    const here = button?.slot === name;
    if (!editing && (!here || !register)) return null;
    const hover = target?.slot === name;
    const x = hover ? target.x : button?.x;
    const style = { '--action-x': x + '%' };
    function move(event) {
        const node = event.currentTarget;
        if (!node.hasPointerCapture(event.pointerId)) return;
        const row = document
            .elementFromPoint(event.clientX, event.clientY)
            ?.closest('[data-action-slot]');
        if (!row || !node.closest('article').contains(row)) return setTarget(null);
        const box = row.getBoundingClientRect();
        const slot = row.dataset.actionSlot;
        const position = Math.round(
            (100 * (event.clientX - box.left - node.offsetWidth / 2)) /
                Math.max(1, box.width - node.offsetWidth),
        );
        setTarget({
            ...button,
            slot,
            x: slot === 'toolbar' ? 100 : Math.max(0, Math.min(100, position)),
        });
    }
    const drag = editing
        ? {
              onPointerDown(event) {
                  if (event.button === 0 && event.isPrimary)
                      event.currentTarget.setPointerCapture(event.pointerId);
              },
              onPointerMove: move,
              onPointerUp() {
                  if (target) update(target);
                  setTarget(null);
              },
              onLostPointerCapture: () => setTarget(null),
              onKeyDown(event) {
                  if (event.key === 'Delete') update(null);
              },
              title: '다른 위치로 끌거나 상단 도구에서 위치를 선택하세요.',
          }
        : { onClick: register, 'aria-haspopup': dialog ? 'dialog' : undefined };
    return (
        <div
            className="action-slot"
            data-action-slot={name}
            data-editing={editing || undefined}
            data-target={hover || undefined}
        >
            {editing && !here && !hover && <span>{config.slots[name]}</span>}
            {here && (
                <button
                    type="button"
                    className="admin-edit action-button"
                    style={style}
                    disabled={saving}
                    {...drag}
                >
                    {label}
                </button>
            )}
            {hover && !here && (
                <span className="admin-caption action-button" style={style}>
                    {label}
                </span>
            )}
        </div>
    );
}
