import { useState } from 'react';
import {
    defaultSeconds,
    defaultSections,
    maxBanners,
    validSeconds,
} from '../../../../shared/home-sections.mjs';
import { uploadPageMedia } from '../../shared/page-media';
import ImagePicker, { UploadButton } from '../../shared/canvas-editor/ImagePicker';
import { bannerImages, bannerPhoto } from './Banner';
import BannerOptions from './BannerOptions';
import BannerDesign from './BannerDesign';

function newBanner(image) {
    return {
        ...defaultSections.banners[0],
        image,
        title: '새 배너',
        accent: '',
        text: '',
        kicker: '',
        button: '강좌 살펴보기',
        to: '/courses',
    };
}

export default function BannerFields({ sections, onChange, slide, setSlide, setUploading }) {
    const { banners, autoPlay } = sections;
    const item = banners[slide];
    const count = banners.length;
    const [message, setMessage] = useState('');

    // 입력 도중 자동 넘김을 끄더라도 수정할 수 없는 시간 오류가 남지 않게 한다.
    function keepDuration(entry) {
        return validSeconds(entry.seconds) ? entry : { ...entry, seconds: defaultSeconds };
    }
    function update(patch) {
        const selected = { ...item, ...patch };
        if (selected.design === undefined) delete selected.design;
        onChange({
            ...sections,
            banners: banners.map((entry, i) =>
                i === slide ? (selected.autoAdvance ? selected : keepDuration(selected)) : entry,
            ),
        });
    }
    function arrange(next, index) {
        setMessage('');
        onChange({ ...sections, banners: next });
        setSlide(index);
    }
    function move(step) {
        const next = banners.slice();
        next.splice(slide, 1);
        next.splice(slide + step, 0, item);
        arrange(next, slide + step);
    }
    function remove() {
        if (window.confirm('이 배너를 목록에서 뺄까요? 저장 전에는 취소할 수 있습니다.'))
            arrange(
                banners.filter((_, i) => i !== slide),
                Math.min(slide, count - 2),
            );
    }

    // 한 장 교체와 여러 장 추가 모두 기존 사진 보관함에 선택 순서대로 올린다.
    async function upload(event) {
        const input = event.target;
        const files = Array.from(input.files);
        const adding = input.multiple;
        input.value = '';
        if (!files.length) return;
        if (adding && files.length + count > maxBanners) {
            setMessage('사진을 최대 ' + (maxBanners - count) + '장 더 추가할 수 있습니다.');
            return;
        }
        setUploading(true);
        const photos = [];
        try {
            for (const file of files) {
                setMessage('사진을 올리는 중… ' + (photos.length + 1) + ' / ' + files.length);
                const { url } = await uploadPageMedia(file);
                photos.push(url);
            }
            if (adding) arrange([...banners, ...photos.map(newBanner)], count);
            else update({ image: photos[0] });
            setMessage(
                adding
                    ? '사진마다 새 배너를 추가했습니다. 문구와 링크를 확인하세요.'
                    : '사진을 교체했습니다. 저장하면 반영됩니다.',
            );
        } catch (error) {
            setMessage(
                error.message + (photos.length ? ' 먼저 올린 사진은 사진 보관함에 있습니다.' : ''),
            );
        } finally {
            setUploading(false);
        }
    }

    return (
        <>
            <div className="banner-order">
                <b>
                    배너 {count} / {maxBanners}
                </b>
                <button
                    type="button"
                    disabled={count >= maxBanners}
                    onClick={() =>
                        arrange(
                            [
                                ...banners,
                                newBanner(item.image === 'none' ? 'ding-book' : item.image),
                            ],
                            count,
                        )
                    }
                >
                    배너 추가
                </button>
                {count < maxBanners && <UploadButton multiple upload={upload} />}
                <label className="banner-master">
                    <input
                        type="checkbox"
                        checked={autoPlay}
                        onChange={(e) =>
                            onChange({
                                ...sections,
                                autoPlay: e.target.checked,
                                banners: banners.map(keepDuration),
                            })
                        }
                    />{' '}
                    전체 자동 넘김
                </label>
            </div>
            <div className="banner-choices">
                {banners.map((entry, i) => (
                    <button
                        type="button"
                        key={i}
                        aria-label={i + 1 + '번 배너 편집'}
                        aria-pressed={slide === i}
                        onClick={() => {
                            setSlide(i);
                            setMessage('');
                        }}
                    >
                        {entry.image !== 'none' ? (
                            <img src={bannerPhoto(entry.image)} alt="" />
                        ) : (
                            <span>객체 배경</span>
                        )}
                        <span>
                            {i + 1}.{' '}
                            {entry.boxes?.find((box) => box.kind === 'text')?.text || entry.title}
                        </span>
                        <small>
                            {autoPlay && entry.autoAdvance && count > 1
                                ? entry.seconds + '초'
                                : '수동'}
                        </small>
                    </button>
                ))}
            </div>
            <div className="banner-order">
                <b>{slide + 1}번 배너</b>
                <button type="button" disabled={slide === 0} onClick={() => move(-1)}>
                    앞으로
                </button>
                <button type="button" disabled={slide === count - 1} onClick={() => move(1)}>
                    뒤로
                </button>
                <button type="button" disabled={count === 1} onClick={remove}>
                    배너 삭제
                </button>
            </div>
            {!item.boxes?.some((b) => b.layer) && (
                <ImagePicker
                    presets={bannerImages}
                    key={slide}
                    image={item.image}
                    onSelect={(image) => {
                        update({ image });
                        setMessage('');
                    }}
                    upload={upload}
                />
            )}
            {message && <p role="status">{message}</p>}
            <BannerOptions
                key={count + '-' + slide}
                item={item}
                update={update}
                autoPlay={autoPlay}
                count={count}
            />
            <BannerDesign item={item} onChange={(design) => update({ design })} />
        </>
    );
}
