// 서버 공개키와 요청마다 새로 만든 브라우저 키로 이번 요청·응답만 보호한다.
// 브라우저 및 Node의 Web Crypto만 사용한다. HTTPS와 세션 권한 확인도 별도로 필요하다.
const curve = { name: 'ECDH', namedCurve: 'P-256' };
const utf8 = new TextEncoder();
const encode = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
function decode(text) {
    if (typeof text !== 'string' || !text || text.length > 8192) throw new Error('전송 형식 오류');
    const bytes = Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
    if (encode(bytes) !== text) throw new Error('전송 형식 오류');
    return bytes;
}

export async function createKeyPair() {
    const pair = await crypto.subtle.generateKey(curve, false, ['deriveBits']);
    return {
        privateKey: pair.privateKey,
        publicKey: encode(await crypto.subtle.exportKey('raw', pair.publicKey)),
    };
}

async function channel(privateKey, publicKey, provider, action) {
    const peer = await crypto.subtle.importKey('raw', decode(publicKey), curve, false, []);
    const bits = await crypto.subtle.deriveBits(
        { name: curve.name, public: peer },
        privateKey,
        256,
    );
    const base = await crypto.subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
    const key = await crypto.subtle.deriveKey(
        {
            name: 'HKDF',
            hash: 'SHA-256',
            salt: new Uint8Array(32),
            info: utf8.encode('mathsite/' + provider + '/' + action),
        },
        base,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt'],
    );
    return {
        async seal(value, direction) {
            const iv = crypto.getRandomValues(new Uint8Array(12));
            const cipher = await crypto.subtle.encrypt(
                { name: 'AES-GCM', iv, additionalData: utf8.encode(direction) },
                key,
                utf8.encode(JSON.stringify(value)),
            );
            return { iv: encode(iv), data: encode(cipher) };
        },
        async open(body, direction) {
            const iv = decode(body.iv);
            if (iv.length !== 12) throw new Error('전송 형식 오류');
            const clear = await crypto.subtle.decrypt(
                { name: 'AES-GCM', iv, additionalData: utf8.encode(direction) },
                key,
                decode(body.data),
            );
            return JSON.parse(new TextDecoder().decode(clear));
        },
    };
}

export async function sealRequest(publicKey, provider, action, payload) {
    const pair = await createKeyPair();
    const session = await channel(pair.privateKey, publicKey, provider, action);
    const encrypted = await session.seal({ payload, time: Date.now() }, 'request');
    return {
        body: { publicKey: pair.publicKey, ...encrypted },
        open: (result) => session.open(result, 'response'),
    };
}

export async function openRequest(privateKey, provider, action, body) {
    const session = await channel(privateKey, body.publicKey, provider, action);
    const { payload, time } = await session.open(body, 'request');
    return { payload, time, reply: (value) => session.seal(value, 'response') };
}
