const { Op, col, fn, where } = require('sequelize');

// 열 이름은 호출부가 정한다. LOCATE는 %와 _도 검색어 그대로 비교한다.
function textFilter(query, columns = ['title']) {
    if (typeof query !== 'string' || !query) return {};
    const term = query.slice(0, 160);
    return {
        [Op.or]: columns.map((column) => where(fn('LOCATE', term, col(column)), { [Op.gt]: 0 })),
    };
}

module.exports = textFilter;
