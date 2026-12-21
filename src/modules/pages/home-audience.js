const { Group, GroupMember } = require('../../models');
const { fail } = require('../../shared/helpers');
const { defaultSections, defaultLayout } = require('../../../shared/home-sections.mjs');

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

async function visibleSections(sections, { userId, editor }) {
    const { layout } = sections;
    if (editor || !layout?.some((r) => r.audience !== undefined)) return sections;
    const groups = await membershipIds(layout, userId);
    const allowed = new Set(layout.filter((r) => canSee(r, userId, groups)).map((r) => r.id));
    const result = { ...sections, layout: [] };
    for (const region of layout) {
        const { id, source, position } = region;
        // 예전 사본에는 독립된 data가 없어 원본의 표시 조건도 충족해야 한다.
        if (source && !region.data && !allowed.has(source)) continue;
        if (allowed.has(id)) {
            const { groupIds, audience, ...visible } = region;
            result.layout.push(visible);
            continue;
        }
        // 기본 영역은 배치 형식만 유지하고 원문·이름·이미지·그룹 번호는 전송하지 않는다.
        const base = defaultLayout.find((r) => r.id === id);
        if (!base) continue;
        result.layout.push({ ...base, hidden: true, ...(position && { position }) });
        if (id !== 'intro') result[id] = defaultSections[id];
        if (id === 'banners') result.autoPlay = defaultSections.autoPlay;
    }
    return result;
}

function coursePreviewLimit(sections) {
    const layout = sections.layout ?? defaultLayout;
    const limits = layout
        .filter((r) => !r.hidden && (r.source ?? r.id) === 'courses')
        .map((r) => (r.data ?? sections).courses.limit);
    return Math.max(0, ...limits);
}

module.exports = { validateRegionGroups, visibleSections, coursePreviewLimit };
