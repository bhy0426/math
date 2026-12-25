import './book-cover.css';

// 강좌 목록과 강사 소개가 같은 교재 표지를 각 영역의 크기에 맞춰 쓴다.
export default function BookCover({ title, index }) {
    return (
        <span className="book-cover" aria-hidden="true" data-edition={index % 5}>
            <small>띵수학</small>
            <b>{title}</b>
        </span>
    );
}
