const { Op, col, fn, where, Transaction } = require('sequelize');
const { Board, sequelize } = require('../../models');
const { fail, parsePositiveInteger } = require('../../shared/helpers');
const { listPage } = require('../../shared/list-page');
const { parseCursor, readPinOrder, pinOrderChanged, nextCursor } = require('./pin-order');

const order = [
    ['is_pinned', 'DESC'],
    ['id', 'DESC'],
];
const attributes = ['id', 'title', 'is_pinned'];

function afterBoard({ pinned, id }) {
    const sameSection = { is_pinned: pinned, id: { [Op.lt]: id } };
    // 고정 공지의 뒤에는 남은 고정 공지와 전체 일반 공지가 이어진다.
    return pinned ? { [Op.or]: [sameSection, { is_pinned: false }] } : sameSection;
}

async function list(query) {
    const search = typeof query.q === 'string' ? query.q.slice(0, 160) : '';
    const filters = [];
    if (search) filters.push(where(fn('LOCATE', search, col('title')), { [Op.gt]: 0 }));
    if (query.cursor === undefined)
        return listPage(
            Board,
            'boards',
            query,
            { where: { [Op.and]: filters }, order },
            attributes,
        );

    const limit = parsePositiveInteger(query.limit ?? 20);
    const page = parsePositiveInteger(query.page ?? 1);
    if (limit > 100) fail(400, '페이지 범위를 확인하세요.');
    const cursor = parseCursor(query.cursor);
    return sequelize.transaction(
        { isolationLevel: Transaction.ISOLATION_LEVELS.REPEATABLE_READ },
        async (transaction) => {
            let pinOrder = await readPinOrder(cursor, transaction);
            const restarted = cursor
                ? await pinOrderChanged(cursor, pinOrder, transaction)
                : query.cursor !== 'start';
            if (restarted && cursor) pinOrder = await readPinOrder(null, transaction);
            if (cursor && !restarted) filters.push(afterBoard(cursor));
            const rows = await Board.findAll({
                where: { [Op.and]: filters },
                attributes,
                order,
                limit: limit + 1,
                transaction,
            });
            const boards = rows.slice(0, limit);
            const hasNext = rows.length > limit;
            return {
                boards,
                pagination: {
                    page: restarted ? 1 : page,
                    limit,
                    count: boards.length,
                    hasNext,
                    nextCursor: hasNext ? nextCursor(boards.at(-1), pinOrder) : null,
                    ...(restarted && { restarted: true }),
                },
            };
        },
    );
}

module.exports = list;
