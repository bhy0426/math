const fs = require('node:fs/promises');
const { createHash } = require('node:crypto');
const path = require('node:path');
const { isDeepStrictEqual } = require('node:util');
const { Page, PageImage, sequelize } = require('../src/models');
const { renderPageHtml } = require('../src/modules/pages/content');
const { pageTitles } = require('../src/modules/pages/service');
const { legacyImageRoot } = require('../src/modules/pages/legacy-media');

const imageSuffix = /\.(?:avif|gif|jpe?g|png|webp)$/i;
// 초기 보관본에는 이 여섯 페이지만 있었다. 이후 추가한 안내 페이지를 요구하지 않는다.
const originalPages = ['boards', 'courses', 'home', 'info', 'login', 'register'];

function fileName(value) {
    if (
        typeof value !== 'string' ||
        !imageSuffix.test(value) ||
        /[\\:\u0000-\u001f]/.test(value) ||
        value.split('/').some((s) => !s || s.startsWith('.'))
    )
        throw new Error('이관 이미지의 상대 경로가 올바르지 않습니다.');
    return value;
}

function validateSnapshot(snapshot) {
    if (
        snapshot?.version !== 1 ||
        !Array.isArray(snapshot.pages) ||
        !Array.isArray(snapshot.images) ||
        !snapshot.files ||
        typeof snapshot.files !== 'object' ||
        Array.isArray(snapshot.files)
    )
        throw new Error('지원하는 MathSite 페이지 내보내기 파일이 아닙니다.');
    const slugs = snapshot.pages.map((page) => page?.slug).sort();
    if (
        !isDeepStrictEqual(slugs, originalPages) &&
        !isDeepStrictEqual(slugs, Object.keys(pageTitles).sort())
    )
        throw new Error('기존 여섯 페이지 또는 현재 전체 페이지를 각각 한 번씩 내보내야 합니다.');
    for (const p of snapshot.pages) {
        if (
            !['publish', 'draft', 'private'].includes(p.status) ||
            [p.title, p.content, p.html].some((value) => typeof value !== 'string')
        )
            throw new Error('페이지 상태 또는 본문이 올바르지 않습니다.');
    }
    for (const [name, digest] of Object.entries(snapshot.files)) {
        fileName(name);
        if (typeof digest !== 'string' || !/^[a-f0-9]{64}$/.test(digest))
            throw new Error('이미지 검증값이 올바르지 않습니다.');
    }
    const ids = new Set();
    const urls = new Set();
    for (const image of snapshot.images) {
        if (
            !Number.isSafeInteger(image.id) ||
            image.id < 1 ||
            ids.has(image.id) ||
            urls.has(image.url) ||
            !/^image\/(avif|gif|jpeg|png|webp)$/.test(image.mime) ||
            !image.sizes ||
            typeof image.sizes !== 'object' ||
            Array.isArray(image.sizes)
        )
            throw new Error('이미지 번호 또는 속성이 올바르지 않습니다.');
        ids.add(image.id);
        urls.add(image.url);
        for (const source of [image, ...Object.values(image.sizes)]) {
            const prefix = '/wp-content/uploads/';
            if (
                typeof source.url !== 'string' ||
                !source.url.startsWith(prefix) ||
                !Object.hasOwn(
                    snapshot.files,
                    fileName(decodeURIComponent(source.url.slice(prefix.length))),
                )
            )
                throw new Error('원본 또는 리사이즈 이미지가 내보내기 목록에 없습니다.');
        }
    }
}

async function verifyFiles(files, root, staging) {
    const dir = await fs.realpath(root);
    for (const [relative, expected] of Object.entries(files)) {
        const file = path.join(dir, relative);
        if (path.relative(dir, await fs.realpath(file)) !== path.normalize(relative))
            throw new Error('심볼릭 링크는 이관하지 않습니다.');
        const bytes = await fs.readFile(file);
        if (createHash('sha256').update(bytes).digest('hex') !== expected)
            throw new Error('이미지 파일이 내보낸 뒤 변경되었습니다. 다시 내보내세요.');
        if (staging) {
            const copy = path.join(staging, relative);
            await fs.mkdir(path.dirname(copy), { recursive: true });
            await fs.writeFile(copy, bytes, { flag: 'wx' });
        }
    }
}

async function compareOrInsert(model, key, values, transaction, verify) {
    const row = await model.findByPk(key, {
        transaction,
        lock: verify ? undefined : transaction.LOCK.UPDATE,
    });
    if (!row) {
        if (verify) throw new Error('이관된 페이지 또는 이미지 레코드가 없습니다.');
        await model.create(values, { transaction });
        return;
    }
    if (Object.entries(values).some(([name, value]) => !isDeepStrictEqual(row.get(name), value)))
        throw new Error('대상 DB에 다른 내용이 있습니다. 저장된 값을 덮어쓰지 않았습니다.');
}

async function transferRows(snapshot, transaction, verify) {
    for (const p of snapshot.pages) {
        await compareOrInsert(
            Page,
            p.slug,
            {
                slug: p.slug,
                title: p.title,
                content: p.content,
                html: renderPageHtml(p.html),
                status: p.status,
                revision: 1,
            },
            transaction,
            verify,
        );
    }
    for (const image of snapshot.images) {
        const { id, url, title, caption, alt, mime, width, height, sizes } = image;
        await compareOrInsert(
            PageImage,
            id,
            { id, url, title, caption, alt, mime, width, height, sizes },
            transaction,
            verify,
        );
    }
}

async function realDestination(file) {
    try {
        return await fs.realpath(file);
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        return path.join(await realDestination(path.dirname(file)), path.basename(file));
    }
}

async function importPages(
    snapshot,
    uploads,
    { apply = false, verify = false, destination = legacyImageRoot } = {},
) {
    validateSnapshot(snapshot);
    const totals = {
        pages: snapshot.pages.length,
        images: snapshot.images.length,
        files: Object.keys(snapshot.files).length,
    };
    if (verify) {
        await verifyFiles(snapshot.files, destination);
        await sequelize.transaction(async (transaction) => {
            await transferRows(snapshot, transaction, true);
            if (
                (await Page.count({ transaction })) !== totals.pages ||
                (await PageImage.count({ transaction })) !== totals.images
            )
                throw new Error('이관 이후 새 페이지 또는 이미지가 추가되었습니다.');
        });
        return totals;
    }
    if (!apply) {
        await verifyFiles(snapshot.files, uploads);
        return totals;
    }
    const source = await fs.realpath(uploads);
    const actualDestination = await realDestination(path.resolve(destination));
    const withinSource = path.relative(source, actualDestination);
    if (
        !withinSource ||
        (!withinSource.startsWith('..' + path.sep) &&
            withinSource !== '..' &&
            !path.isAbsolute(withinSource))
    )
        throw new Error('이관 대상은 이전 사진 원본 폴더 외부의 새 폴더여야 합니다.');
    await fs.mkdir(path.dirname(actualDestination), { recursive: true });
    const fingerprint = createHash('sha256')
        .update(JSON.stringify(Object.entries(snapshot.files).sort()))
        .digest('hex');
    const staging = await fs.mkdtemp(actualDestination + '.staging-');
    try {
        await verifyFiles(snapshot.files, source, staging);
        await fs.writeFile(path.join(staging, '.source-sha256'), fingerprint);
        await sequelize.transaction(async (transaction) => {
            await transferRows(snapshot, transaction, false);
            // 참조할 파일을 먼저 한꺼번에 공개한다. DB 커밋 전에 중단돼도 같은 원본으로 재시도한다.
            try {
                await fs.rename(staging, actualDestination);
            } catch (error) {
                if (!['EEXIST', 'ENOTEMPTY', 'EPERM', 'EACCES'].includes(error.code)) throw error;
                const stat = await fs.lstat(actualDestination);
                if (!stat.isDirectory() || stat.isSymbolicLink()) throw error;
                if (
                    (await fs.readFile(path.join(actualDestination, '.source-sha256'), 'utf8')) !==
                    fingerprint
                )
                    throw new Error('대상 폴더에 다른 이미지 묶음이 있습니다.');
                await verifyFiles(snapshot.files, actualDestination);
            }
        });
    } finally {
        await fs.rm(staging, { recursive: true, force: true });
    }
    return totals;
}

if (require.main === module) {
    (async () => {
        const [manifest, uploads, option] = process.argv.slice(2);
        if (
            !manifest ||
            !uploads ||
            (option && !['--apply', '--verify'].includes(option)) ||
            process.argv.length > 5
        )
            throw new Error(
                '사용법: node scripts/import-page-archive.js 원본.json uploads폴더 [--apply | --verify]',
            );
        const apply = option === '--apply';
        const verify = option === '--verify';
        const snapshot = JSON.parse(await fs.readFile(manifest, 'utf8'));
        const totals = await importPages(snapshot, uploads, { apply, verify });
        console.log(
            apply ? '페이지 이관 완료' : verify ? '이관 후 원본 일치 확인' : '원본 파일 검증 완료',
            totals,
        );
    })()
        .catch((error) => {
            console.error(
                error.name?.startsWith('Sequelize')
                    ? '이미 존재하는 데이터와 DB 설정을 확인하세요.'
                    : error.message,
            );
            process.exitCode = 1;
        })
        .finally(() => sequelize.close());
}

module.exports = { importPages };
