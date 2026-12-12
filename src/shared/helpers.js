function fail(status, message) {
    const error = new Error(message);
    error.status = status;
    error.expose = true;
    throw error;
}

function parseRequiredText(value, label, max = 160) {
    if (typeof value !== 'string' || !value.trim() || value.trim().length > max)
        fail(400, `${label}: 1~${max}자의 문자열을 입력하세요.`);
    return value.trim();
}

function parsePositiveInteger(value) {
    if (!/^\d+$/.test(String(value)) || !Number.isSafeInteger(Number(value)) || Number(value) < 1)
        fail(400, '올바른 ID를 입력하세요.');
    return Number(value);
}

function parseIdList(values) {
    if (!Array.isArray(values)) fail(400, '선택 목록을 배열로 보내세요.');
    const unique = new Set();
    for (const value of values) {
        if (!['string', 'number'].includes(typeof value)) fail(400, '잘못된 선택입니다.');
        unique.add(parsePositiveInteger(value));
    }
    return [...unique].sort((a, b) => a - b);
}

function parseBoolean(value) {
    if ([true, 'true', 1, '1'].includes(value)) return true;
    if ([false, 'false', 0, '0'].includes(value)) return false;
    fail(400, 'true 또는 false를 입력하세요.');
}

function parseEmail(value) {
    const result = parseRequiredText(value, '이메일', 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)) fail(400, '이메일 형식을 확인하세요.');
    return result;
}

function parseUsername(value) {
    const result = parseRequiredText(value, '아이디', 40).toLowerCase();
    if (!/^[a-z][a-z0-9_]{3,39}$/.test(result))
        fail(400, '아이디는 영문 소문자로 시작하는 영문·숫자·밑줄 4~40자입니다.');
    return result;
}

module.exports = {
    fail,
    parseRequiredText,
    parsePositiveInteger,
    parseIdList,
    parseBoolean,
    parseEmail,
    parseUsername,
};
