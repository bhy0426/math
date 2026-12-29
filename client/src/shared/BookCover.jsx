import './book-cover.css';

// 강좌 목록과 강사 소개가 같은 교재 표지를 각 영역의 크기에 맞춰 쓴다.
export default function BookCover({ title, index, editable }) {
    return (
        <span className="book-cover" aria-hidden="true" data-edition={index % 5}>
            <small data-piece={editable ? 'cover-brand' : undefined}>띵수학</small>
            <b data-live="" data-piece={editable ? 'cover-title' : undefined}>
                {title}
            </b>
        </span>
    );
}
