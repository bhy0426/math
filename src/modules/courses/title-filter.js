const { Op, col, fn, where } = require('sequelize');

// 강좌와 강의 모두 %와 _를 와일드카드가 아닌 제목의 일부로 검색한다.
function titleFilter(query) {
    if (typeof query !== 'string' || !query) return {};
    return { [Op.and]: where(fn('LOCATE', query.slice(0, 160), col('title')), { [Op.gt]: 0 }) };
}

module.exports = titleFilter;
