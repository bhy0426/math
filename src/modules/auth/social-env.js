const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { parse } = require('dotenv');
const { fail } = require('../../shared/helpers');
const { ENV_NAMES, socialConfig } = require('./social.config');

const envStore = { file: () => path.resolve('.env') };

function appOrigin() {
    try {
        const url = new URL(process.env.APP_URL);
        const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
        if (url.protocol === 'https:' || (loopback && url.protocol === 'http:')) return url.origin;
    } catch {}
    return null;
}

function callbackFor(provider) {
    return appOrigin() + '/auth/' + provider + '/callback';
}

function credential(value, minimum) {
    if (
        typeof value !== 'string' ||
        value.length < minimum ||
        value.length > 512 ||
        !/^[a-zA-Z0-9._~-]+$/.test(value)
    )
        fail(400, '발급받은 ID와 시크릿을 공백 없이 확인하세요.');
    return value;
}

function proposedKeys(provider, body) {
    const names = ENV_NAMES[provider];
    const values = {
        [names.clientId]: credential(body.clientId, 8),
        [names.clientSecret]: credential(body.clientSecret, 12),
        [names.redirectUri]: callbackFor(provider),
    };
    return { values, config: socialConfig(provider, values) };
}

// 키 이외의 설정은 다시 직렬화하지 않는다. 중복 선언과 파일 충돌은 직접 확인하도록 중단한다.
function updatedText(original, values) {
    const before = parse(original);
    const newline = original.includes('\r\n') ? '\r\n' : '\n';
    let text = original;
    for (const [name, value] of Object.entries(values)) {
        if ((before[name] ?? '') !== (process.env[name] ?? ''))
            fail(409, '실행 중인 설정과 파일이 다릅니다. 서버 설정을 먼저 확인하세요.');
        const pattern = new RegExp(
            '^[ \\t]*(?:export[ \\t]+)?' + name + '[ \\t]*=[^\\r\\n]*',
            'gm',
        );
        const matches = text.match(pattern) || [];
        if (matches.length > 1 || (!matches.length && name in before))
            fail(409, '같은 설정이 중복되거나 지원하지 않는 형식입니다.');
        const line = name + '=' + value;
        if (matches.length) text = text.replace(pattern, () => line);
        else text += (text && !text.endsWith('\n') ? newline : '') + line + newline;
    }
    if (!isDeepStrictEqual(parse(text), { ...before, ...values }))
        fail(409, '다른 설정을 보존할 수 없어 저장하지 않았습니다.');
    return text;
}

// 같은 폴더에서 완성된 파일만 교체한다. 실패해도 이전 파일이나 권한이 노출되지 않는다.
function replaceFile(file, expected, text) {
    const temp = file + '.' + randomUUID() + '.tmp';
    try {
        fs.writeFileSync(temp, text, { flag: 'wx', mode: 0o600, flush: true });
        if (fs.readFileSync(file, 'utf8') !== expected)
            fail(409, '다른 작업자가 설정을 변경했습니다.');
        fs.renameSync(temp, file);
    } finally {
        fs.rmSync(temp, { force: true });
    }
}

function writeSocialEnv(values) {
    const file = envStore.file();
    if (!fs.lstatSync(file).isFile()) fail(409, '설정 파일 경로를 확인하세요.');
    const original = fs.readFileSync(file, 'utf8');
    const next = updatedText(original, values);
    replaceFile(file, original, next);
    return () => replaceFile(file, next, original);
}

module.exports = { envStore, appOrigin, callbackFor, proposedKeys, writeSocialEnv };
