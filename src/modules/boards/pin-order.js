const { createHash } = require('node:crypto');
const { Op } = require('sequelize');
const { Board } = require('../../models');
const { fail, parsePositiveInteger } = require('../../shared/helpers');

function parseCursor(value) {
    // 저장해 둔 이전 형식의 커서는 첫 페이지에서 다시 시작한다.
    if (value === 'start' || (typeof value === 'string' && /^[01]-\d+$/.test(value))) return null;
    const match = typeof value === 'string' && /^([01])-(\d+)-(\d+)-([a-f0-9]{64})$/.exec(value);
    if (!match) fail(400, '공지 페이지 위치를 확인하세요.');
    return {
        pinned: match[1] === '1',
        id: parsePositiveInteger(match[2]),
        latestId: parsePositiveInteger(match[3]),
        fingerprint: match[4],
    };
}

function fingerprint(pinnedIds, anchorId) {
    return createHash('sha256')
        .update(pinnedIds.filter((id) => id !== anchorId).join(','))
        .digest('hex');
}

async function readPinOrder(cursor, transaction) {
    const latestId = cursor?.latestId ?? (await Board.max('id', { transaction })) ?? 0;
    // 새로 등록된 고정 공지는 현재 순서의 변경으로 보지 않는다.
    const candidates = [{ id: { [Op.lte]: latestId } }];
    if (cursor) candidates.push({ id: cursor.id });
    const rows = await Board.findAll({
        attributes: ['id'],
        where: { is_pinned: true, [Op.or]: candidates },
        order: [['id', 'ASC']],
        raw: true,
        transaction,
    });
    return { latestId, pinnedIds: rows.map(({ id }) => id) };
}

async function pinOrderChanged(cursor, order, transaction) {
    if (fingerprint(order.pinnedIds, cursor.id) !== cursor.fingerprint) return true;
    if (order.pinnedIds.includes(cursor.id) === cursor.pinned) return false;
    // 마지막으로 본 공지가 삭제된 경우에는 번호를 기준으로 계속 이동할 수 있다.
    return Boolean(await Board.count({ where: { id: cursor.id }, transaction }));
}

function nextCursor(board, order) {
    return [
        Number(board.is_pinned),
        board.id,
        order.latestId,
        fingerprint(order.pinnedIds, board.id),
    ].join('-');
}

module.exports = { parseCursor, readPinOrder, pinOrderChanged, nextCursor };
