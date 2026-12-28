import { defaultLayout, listLimits, textLimits } from '../../../../shared/home-sections.mjs';
import { regionPreset } from '../../shared/canvas-editor/region-presets.mjs';
import BannerStudio from './BannerStudio';
import BannerFields from './BannerFields';
import RegionEditor from '../../shared/layout-editor/RegionEditor';
import { replaceRegion } from '../../shared/layout-editor/regions.mjs';
import './editor.css';

// 배너·바로가기·목록의 입력 항목만 메인에서 결정한다.
export default function SectionEditor({ area, slide, setSlide, ...editor }) {
    const { item, sections, onChange, previewSlide } = editor;
    if (item.boxes || area === 'intro') return <RegionEditor {...editor} />;
    const fields = item.data ?? sections;
    const value = fields[area];
    function setFields(next) {
        const updated = item.data ? { ...item, data: next } : item;
        const document = item.data ? replaceRegion(sections, updated, defaultLayout) : next;
        // 기본 설정을 바꾸는 동안에도 불러온 제목·바로가기 상자가 이전 값으로 남지 않게 한다.
        const seed = editor.preset?.boxes.length ? regionPreset(updated, document) : editor.preset;
        onChange(document, seed);
    }
    function update(next) {
        setFields({ ...fields, [area]: next });
    }
    const banner = area === 'banners' && value[previewSlide];
    const timed = banner && fields.autoPlay && value.length > 1 && banner.autoAdvance;
    function studio({ busy, setUploading }) {
        return (
            area === 'banners' && (
                <BannerStudio
                    key={slide + '-' + value.length}
                    item={value[slide]}
                    busy={busy}
                    setUploading={setUploading}
                    update={(next) => update(value.map((item, i) => (i === slide ? next : item)))}
                />
            )
        );
    }
    function options({ setUploading }) {
        return area === 'banners' ? (
            <BannerFields
                sections={fields}
                onChange={setFields}
                setUploading={setUploading}
                slide={slide}
                setSlide={setSlide}
            />
        ) : area === 'shortcuts' ? (
            <ShortcutFields items={value} update={update} />
        ) : (
            <div className="list-options">
                <label>
                    목록 제목
                    <input
                        required
                        maxLength={textLimits.listTitle}
                        value={value.title}
                        onChange={(e) => update({ ...value, title: e.target.value })}
                    />
                </label>
                <label>
                    표시 개수
                    <select
                        value={value.limit}
                        onChange={(e) => update({ ...value, limit: Number(e.target.value) })}
                    >
                        {Array.from({ length: listLimits[area] }, (_, i) => (
                            <option value={i + 1} key={i}>
                                {i + 1}개
                            </option>
                        ))}
                    </select>
                </label>
            </div>
        );
    }
    return (
        <RegionEditor
            {...editor}
            slide={area === 'banners' ? slide : 0}
            renderStudio={studio}
            renderOptions={options}
            previewNote={
                banner && (
                    <>
                        {previewSlide + 1} / {value.length} ·{' '}
                        {timed ? '표시 시간 ' + banner.seconds + '초' : '자동 전환 없음'} ·{' '}
                    </>
                )
            }
        />
    );
}

function ShortcutFields({ items, update }) {
    function move(index, step) {
        const next = items.slice();
        next.splice(index + step, 0, ...next.splice(index, 1));
        update(next);
    }
    return (
        <div className="shortcut-options">
            {items.map((link, index) => {
                function change(patch) {
                    update(items.map((item) => (item === link ? { ...item, ...patch } : item)));
                }
                return (
                    <div key={link.to}>
                        <b>{index + 1}.</b>
                        <label>
                            메뉴 이름
                            <input
                                required
                                value={link.label}
                                maxLength={textLimits.shortcutLabel}
                                onChange={(e) => change({ label: e.target.value })}
                            />
                        </label>
                        <label>
                            설명
                            <input
                                value={link.text}
                                maxLength={textLimits.shortcutText}
                                onChange={(e) => change({ text: e.target.value })}
                            />
                        </label>
                        <button
                            type="button"
                            aria-label={link.label + ' 앞으로'}
                            disabled={!index}
                            onClick={() => move(index, -1)}
                        >
                            앞으로
                        </button>
                        <button
                            type="button"
                            aria-label={link.label + ' 뒤로'}
                            disabled={index === items.length - 1}
                            onClick={() => move(index, 1)}
                        >
                            뒤로
                        </button>
                    </div>
                );
            })}
        </div>
    );
}
