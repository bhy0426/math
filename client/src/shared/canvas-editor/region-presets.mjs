import { canvasWidth, canvasHeight, shortcutImages } from '../../../../shared/banner-layout.mjs';
import { validatePhoto } from '../../../../shared/banner-links.mjs';
import { isIntroCopy } from '../../../../shared/home-sections.mjs';
import { pageGuides } from '../../../../shared/page-guides.mjs';
import { validateCanvasBoxes } from '../../../../shared/page-canvas.mjs';
import { textBox } from './presets.mjs';

function shortcuts(links) {
    if (![4, 5].includes(links.length)) return;
    const width = canvasWidth / links.length;
    return links.flatMap(({ to, label, text }, index) => {
        const x = index * width;
        const link = { to, newTab: false };
        const icon = {
            kind: 'image',
            image: shortcutImages[to],
            alt: label,
            fit: 'contain',
            x: x + Math.round((width - 62) / 2),
            y: 5,
            width: 62,
            height: 62,
            link,
        };
        const title = { ...textBox(label, x + 10, 70, width - 20, 36, 24), align: 'center', link };
        if (!text) return [icon, title];
        const description = {
            ...textBox(text, x + 12, 106, width - 24, 40, 16, '#40566b'),
            bold: false,
            align: 'center',
            link,
        };
        return [icon, title, description];
    });
}

const read = (node) => node?.textContent.replace(/\s+/g, ' ').trim();

function photoBox(img, x, width) {
    const image = img.getAttribute('src');
    validatePhoto(image);
    return {
        kind: 'image',
        image,
        alt: img.alt,
        fit: 'contain',
        x,
        y: 32,
        width,
        height: canvasHeight - 64,
    };
}

function linkBox(anchor, x, width) {
    return {
        ...textBox(read(anchor), x, 320, width, 60, 23, '#ffffff'),
        link: { to: anchor.getAttribute('href'), newTab: anchor.target === '_blank' },
        align: 'center',
        highlight: '#154d80',
    };
}

// 공개 안내만 읽는다. 편집 도중인 문서, 긴 글, 지원하지 않는 구성은 그대로 남긴다.
function introduction(node) {
    const intro = node?.matches('.page-intro') ? node : node?.querySelector('.page-intro');
    const slug = intro?.closest('[data-page]')?.dataset.page;
    if (!slug || slug === 'course-detail') return;
    if (slug !== 'home' && !isIntroCopy(slug) && !Object.hasOwn(pageGuides, slug)) return;
    const body = intro.querySelector(':scope > .page-body');
    const title = intro.querySelector(':scope > .page-heading > h2');
    if (!body || !title || body.matches('.editor-styles-wrapper,.is-preview')) return;
    if (
        body.querySelector(
            '[role],[hidden],[aria-hidden],[contenteditable],:not(p,h2,h3,h4,b,strong,em,i,span,br,a,figure,img)',
        )
    )
        return;
    const links = body.querySelectorAll('a');
    const images = body.querySelectorAll('img');
    if (links.length > 1 || images.length > 1 || body.querySelector('a img')) return;
    const anchor = links[0];
    if (anchor && anchor.parentElement !== body && read(anchor.parentElement) !== read(anchor))
        return;
    const heading = title.cloneNode(true);
    heading
        .querySelectorAll('button,[role],input,select,textarea,[hidden],[aria-hidden]')
        .forEach((child) => child.remove());
    const blocks = body.cloneNode(true);
    blocks.querySelector('a')?.remove();
    blocks.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
    const paragraphs = Array.from(blocks.childNodes)
        .filter((child) => child.nodeType !== 8)
        .map((child) => child.textContent.trim())
        .filter(Boolean);
    const text = paragraphs.join('\n');
    const width = images.length ? 636 : 1044;
    const lines = text
        .split('\n')
        .reduce((sum, line) => sum + Math.ceil(line.length / Math.floor(width / 25)), 0);
    if ((!text && !images.length && !anchor) || lines > (anchor ? 5 : 7)) return;
    const boxes = [textBox(read(heading), 64, 40, width, 86, 50)];
    if (text)
        boxes.push({
            ...textBox(text, 64, 139, width, anchor ? 166 : 243, 25, '#304960'),
            bold: false,
        });
    if (anchor)
        boxes.push(
            linkBox(anchor, 64, Math.min(width, Math.max(232, read(anchor).length * 24 + 54))),
        );
    if (images.length) boxes.push(photoBox(images[0], 744, 390));
    return boxes;
}

// 강사 사진은 다음·이전 기능을 가진 원래 앨범을 유지한다.
function teacher(node) {
    const hero = node?.matches('.teacher-hero') ? node : node?.querySelector('.teacher-hero');
    if (!hero || hero.querySelector('.teacher-copy :is([role],input,button,[hidden])')) return;
    const links = hero.querySelectorAll('.teacher-links a');
    if (!hero.querySelector('.teacher-portrait img') || links.length !== 2) return;
    return [
        textBox(read(hero.querySelector('.teacher-subject')), 56, 20, 1068, 49, 32, '#154d80'),
        textBox(read(hero.querySelector('#teacher-name')), 56, 74, 1068, 109, 82),
        textBox(read(hero.querySelector('.teacher-copy > p')), 56, 192, 1068, 96, 46),
        ...Array.from(links, (anchor, i) => ({
            ...linkBox(anchor, 56 + i * 314, 290),
            size: 31,
            height: 76,
        })),
    ];
}

function presetBoxes(item, sections, node) {
    const source = item.source ?? item.id;
    const fields = item.data ?? sections;
    switch (source) {
        case 'shortcuts':
            return shortcuts(fields.shortcuts);
        case 'courses':
        case 'boards':
            return [textBox(fields[source].title, 12, 0, 1156, 55, 34)];
        case 'intro':
        case 'qna':
            return introduction(node);
        case 'profile':
            return teacher(node);
    }
}

// 실제 폼·회원 정보·목록 데이터는 캔버스에 복사하지 않고 별도 편집 공간을 제공한다.
export function regionPreset(item, sections, contentNode) {
    try {
        const boxes = presetBoxes(item, sections, contentNode);
        if (boxes) return { boxes: validateCanvasBoxes(boxes), placement: 'replace' };
    } catch {
        // 원본을 손실 없이 표시할 수 없는 경우에는 원래 영역을 유지한다.
    }
    return { boxes: [], placement: 'above' };
}
