const { Group, GroupMember, Page } = require('../../models');
const { fail } = require('../../shared/helpers');
const {
    defaultSections,
    defaultLayout,
    sectionsSlug,
    validateSections,
} = require('../../../shared/home-sections.mjs');

// 그룹 삭제 후에도 기존 설정은 비공개로 남긴다. 새로 선택한 그룹만 존재 여부를 확인한다.
async function validateRegionGroups(layout, previous) {
    const targets = layout.filter((region) => region.audience === 'groups');
    if (!targets.length) return;
    const saved = previous ? (JSON.parse(previous).layout ?? []) : [];
    const added = new Set();
    for (const region of targets) {
        const existing = saved.find((item) => item.id === region.id)?.groupIds ?? [];
        for (const id of region.groupIds) if (!existing.includes(id)) added.add(id);
    }
    if (added.size && (await Group.count({ where: { id: [...added] } })) !== added.size)
        fail(400, '삭제된 그룹이 있습니다. 표시할 그룹을 다시 선택하세요.');
}

// 영역 수와 관계없이 회원의 현재 소속은 요청당 최대 한 번만 조회한다.
async function membershipIds(layout, userId) {
    if (!userId || !layout.some((r) => r.audience === 'groups')) return new Set();
    const rows = await GroupMember.findAll({
        where: { user_id: userId },
        attributes: ['group_id'],
        raw: true,
    });
    return new Set(rows.map((row) => row.group_id));
}

function canSee({ audience = 'all', groupIds }, userId, groups) {
    if (audience === 'all') return true;
    if (audience === 'members') return Boolean(userId);
    return audience === 'groups' && groupIds.some((id) => groups.has(id));
}

// 권한 때문에 본문 한 줄이 통째로 사라진 경우만 응답 좌표를 당긴다.
// 원본의 순서(겹침 순서), 직접 숨긴 영역, 사이드와 헤더·푸터는 그대로 둔다.
function closeAudienceGaps(layout, visible) {
    if (!layout[0]?.position) return;
    const shown = new Map(visible.filter((r) => !r.hidden).map((r) => [r.id, r]));
    const rows = new Map();
    for (const { id, hidden, position } of layout) {
        const { y, zone = 'main' } = position;
        if (hidden || zone !== 'main') continue;
        if (!rows.has(y)) rows.set(y, []);
        if (shown.has(id)) rows.get(y).push(shown.get(id));
    }

    const tops = [...rows.keys()].sort((a, b) => a - b);
    let offset = 0;
    let bottom = 0;
    for (const [index, top] of tops.entries()) {
        const row = rows.get(top);
        if (!row.length) {
            // 이전 영역이 걸쳐 있으면 겹침을 유지하고, 아니면 다음 줄까지의 거리만 뺀다.
            if (top >= bottom && index + 1 < tops.length) offset += tops[index + 1] - top;
            continue;
        }
        if (row.some((r) => r.position.lockMove || (r.scroll && r.scroll !== 'flow'))) offset = 0;
        for (const region of row) {
            bottom = Math.max(bottom, top + region.height);
            if (offset) region.position = { ...region.position, y: top - offset };
        }
    }
}

// 일반 페이지에서는 자유 영역만 필터링한다. 메인의 기본 영역은 빈 자리와 기본 문구로 대체한다.
async function visibleSections(
    sections,
    { userId, editor, canManage },
    { placeholders = [], managerRegions = [] } = {},
) {
    const { layout } = sections;
    if (editor) return sections;
    if (sections.popups)
        sections = { ...sections, popups: sections.popups.filter((item) => item.enabled) };
    if (!layout) return sections;
    // 숨김 영역과 관리자 전용 영역의 글·사진·추가 안내는 동일하게 보호한다.
    const hideContent = (r) => r.hidden || (!canManage && managerRegions.includes(r.id));
    if (
        !layout.some(
            (r) =>
                r.audience !== undefined ||
                ((r.canvas || r.interaction || r.background) && hideContent(r)),
        )
    )
        return sections;
    const groups = await membershipIds(layout, userId);
    const allowed = new Set(layout.filter((r) => canSee(r, userId, groups)).map((r) => r.id));
    const result = { ...sections, layout: [] };
    for (const region of layout) {
        const { id, source, position } = region;
        // 예전 사본에는 독립된 data가 없어 원본의 표시 조건도 충족해야 한다.
        if (source && !region.data && !allowed.has(source)) continue;
        if (allowed.has(id)) {
            const { groupIds, audience, ...visible } = region;
            if (hideContent(visible)) {
                delete visible.canvas;
                delete visible.background;
                delete visible.interaction;
            }
            result.layout.push(visible);
            continue;
        }
        // 기본 영역은 배치 형식만 유지하고 원문·이름·이미지·그룹 번호는 전송하지 않는다.
        const base = placeholders.find((r) => r.id === id);
        if (!base) continue;
        result.layout.push({ ...base, hidden: true, ...(position && { position }) });
        if (id !== 'intro') result[id] = defaultSections[id];
        if (id === 'banners') result.autoPlay = defaultSections.autoPlay;
    }
    closeAudienceGaps(layout, result.layout);
    return result;
}

async function readHome(viewer = {}) {
    const page = await Page.findByPk(sectionsSlug, {
        attributes: ['content', 'status', 'revision'],
    });
    if (!page) return { sections: defaultSections, revision: 0 };
    if (page.status !== 'publish') fail(404, '공개된 페이지가 없습니다.');
    const saved = validateSections(JSON.parse(page.content));
    return {
        sections: await visibleSections(saved, viewer, { placeholders: defaultLayout }),
        revision: page.revision,
    };
}

function coursePreviewLimit(sections) {
    const layout = sections.layout ?? defaultLayout;
    const limits = layout
        .filter((r) => !r.hidden && (r.source ?? r.id) === 'courses')
        .map((r) => (r.data ?? sections).courses.limit);
    return Math.max(0, ...limits);
}

// 손님에게 강좌 소개 영역이 보일 때만 공개 강좌 검색을 허용한다.
async function canGuestsSearchCourses() {
    const { sections } = await readHome();
    return coursePreviewLimit(sections) > 0;
}

module.exports = {
    readHome,
    visibleSections,
    validateRegionGroups,
    coursePreviewLimit,
    canGuestsSearchCourses,
};
