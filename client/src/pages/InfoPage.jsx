import { Navigate, useLocation } from 'react-router-dom';
import { Page } from '../shared/components';

export default function InfoPage() {
    const { hash, search } = useLocation();
    // Q&A가 이 화면에 함께 있던 때의 주소(/info#qna, /info?questionId=번호)는 새 화면으로 보낸다.
    if (hash === '#qna' || new URLSearchParams(search).has('questionId'))
        return <Navigate to={'/info/qna' + search} replace />;
    return <Page title="학원 소개" slug="info" />;
}
