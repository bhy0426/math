// DB의 ID는 삭제한 번호를 건너뛰므로, 최신 글부터 거꾸로 센 순서 번호를 보여 준다.
// 예: 전체 23개, 한 쪽에 20개면 1쪽은 23~4번, 2쪽은 3~1번이다.
export default function orderNumber({ total, page, limit }, index) {
    return total - (page - 1) * limit - index;
}
