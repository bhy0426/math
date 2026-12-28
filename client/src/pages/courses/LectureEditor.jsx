import EditorPanel from './EditorPanel';
import { useState } from 'react';
import { api } from '../../shared/api';
import { DeleteButton, Field, Form } from '../../shared/components';
import { useAction } from '../../shared/hooks';
import { uploadInChunks } from '../streaming/chunkUpload';

const videoStatusText = {
    YOUTUBE: '유튜브 재생',
    NO_VIDEO: '영상 없음',
    ORIGINAL: '원본 재생',
    PROCESSING: '변환 중',
    READY: 'HLS 준비 완료',
    FAILED: '변환 실패',
};

// streamingEnabled: 서버에서 자체 스트리밍을 켠 경우에만 true. 영상 파일 입력칸을 함께 보여 준다.
export default function LectureEditor({ courseId, lecture, streamingEnabled, onChange, onClose }) {
    const action = useAction();
    const [progress, setProgress] = useState(null); // 영상 조각 업로드 진행률(%)
    const base = `/courses/${courseId}/lectures`;
    const path = lecture ? `${base}/${lecture.id}` : base;

    function save(form, element) {
        return action.run(async () => {
            // 영상은 먼저 조각으로 올리고, 강의 저장 요청에는 uploadId만 보낸다.
            const video = form.get('video');
            form.delete('video');
            if (video?.size) {
                setProgress(0);
                try {
                    form.set('uploadId', await uploadInChunks(base, video, setProgress));
                } finally {
                    setProgress(null);
                }
            }
            form.set('isPublished', String(form.has('isPublished')));
            const result = await api(
                lecture ? 'PATCH' : 'POST',
                path,
                Object.fromEntries(form.entries()),
            );
            if (!lecture) element.reset();
            else if (streamingEnabled) element.elements.video.value = '';
            onChange(result);
            return result;
        });
    }

    function remove() {
        return action.run(async () => {
            const result = await api('DELETE', path);
            onChange();
            return result;
        });
    }

    function convert() {
        return action.run(async () => {
            const result = await api('POST', path + '/convert');
            onChange();
            return result;
        });
    }

    return (
        <EditorPanel
            title="영상 등록"
            label={lecture ? '영상 수정' : '영상 추가'}
            busy={action.busy}
            onClose={onClose}
        >
            {lecture && (
                <p>
                    {videoStatusText[lecture.videoStatus]} ·{' '}
                    {lecture.is_published ? '공개' : '비공개'}
                    {['ORIGINAL', 'FAILED'].includes(lecture.videoStatus) && (
                        <button
                            className="btn"
                            type="button"
                            disabled={action.busy}
                            onClick={convert}
                        >
                            영상 변환·재시도
                        </button>
                    )}
                </p>
            )}
            <Form busy={action.busy} onSubmit={save}>
                <Field
                    label="강의명"
                    name="title"
                    defaultValue={lecture?.title}
                    maxLength={160}
                    required
                />
                <Field
                    label="설명"
                    name="description"
                    as="textarea"
                    defaultValue={lecture?.description}
                    maxLength={10000}
                />
                <Field
                    label="순서"
                    name="position"
                    type="number"
                    min="1"
                    defaultValue={lecture?.position || 1}
                    required
                />
                <Field
                    label="유튜브 링크 (유튜브에서 공개 상태를 ‘일부 공개’로 설정)"
                    name="youtubeUrl"
                    type="text"
                    inputMode="url"
                    placeholder="https://youtu.be/영상ID"
                    defaultValue={lecture?.youtubeId ? `https://youtu.be/${lecture.youtubeId}` : ''}
                    required={!lecture && !streamingEnabled}
                />
                {streamingEnabled && (
                    <Field
                        label="영상 파일 (5GB 이하, 유튜브 링크가 있으면 유튜브로 재생)"
                        name="video"
                        type="file"
                        accept="video/mp4,video/webm"
                    />
                )}
                <Field
                    label="강의 공개"
                    name="isPublished"
                    type="checkbox"
                    defaultChecked={lecture ? Boolean(lecture.is_published) : true}
                />
                <button className="btn btn-primary">{lecture ? '수정 저장' : '강의 등록'}</button>
                {lecture && <DeleteButton onDelete={remove}>강의 삭제</DeleteButton>}
            </Form>
            {progress !== null && (
                <p role="status">
                    영상 업로드 중 <progress max="100" value={progress} /> {progress}%
                </p>
            )}
            {action.message && <p role="status">{action.message}</p>}
        </EditorPanel>
    );
}
