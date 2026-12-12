const { fail, parsePositiveInteger } = require('./helpers');

const pageRangeError = '페이지 범위를 확인하세요.';

function readPageParams(query) {
    const page = parsePositiveInteger(query.page ?? 1);
    const limit = parsePositiveInteger(query.limit ?? 20);
    if (limit > 100) fail(400, pageRangeError);
    return { page, limit };
}

async function listPage(model, key, query, options = {}, pageAttributes) {
    // Existing API callers can still request the original list shape.
    if (query.page === undefined && query.limit === undefined)
        return { [key]: await model.findAll(options) };

    const { page, limit } = readPageParams(query);
    const offset = (page - 1) * limit;
    if (!Number.isSafeInteger(offset) || offset > 1_000_000) fail(400, pageRangeError);
    const rows = await model.findAll({
        ...options,
        ...(pageAttributes && { attributes: pageAttributes }),
        limit: limit + 1,
        offset,
    });
    const items = rows.slice(0, limit);
    return {
        [key]: items,
        pagination: { page, limit, count: items.length, hasNext: rows.length > limit },
    };
}

module.exports = { listPage, readPageParams };
