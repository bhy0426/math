# 현재 페이지에서 WordPress로 편집하기

관리자로 로그인하고 **페이지 편집**을 누른다. 기존 페이지에 있는 글을 누르면 굵게·기울임·링크·정렬 도구가 뜬다. **글·사진 설정**을 누르면 선택한 블록의 글자 크기와 색상, 사진의 크기·비율·테두리·대체 설명 등을 설정할 수 있다. 사진을 선택하면 **Replace** 메뉴에서 새 사진을 업로드하거나 기존 미디어를 고를 수 있다. 캡션은 사진 도구 모음에서 편집한다.

하단의 **+**에서 문단·제목·이미지·목록·그룹·열 등 본문 블록을 추가할 수 있다. 블록 도구 모음으로 본문 순서를 바꾼다. 새 기능 버튼·폼·사용자 HTML·동적 블록은 추가할 수 없다. 기존 WordPress 버튼의 문구·모양은 편집할 수 있으며 주소와 동작은 보호한다. 등록되지 않았거나 문법이 맞지 않는 기존 블록은 원문으로 표시한다. 메뉴·강좌 목록·로그인 등 React가 그리는 기능과 화면은 각 모듈에서 관리한다.

미리보기로 변경 내용을 확인하고 **저장**을 누른다. 이미 공개된 페이지는 바로 반영되며 초안은 **저장하고 공개**를 눌러야 표시된다. 미저장 상태에서 이동하면 확인 메시지가 뜨고, 다른 창에서 먼저 저장하면 작성 중인 변경을 보존하고 충돌을 알려 준다. 새 사진은 선택할 때 WordPress 미디어에 업로드되므로 페이지 편집을 취소해도 미디어에는 남을 수 있다. 사진 자르기·회전은 WordPress 관리자 화면에서 한다.

| 코드                                                                        | 역할                                                 |
| --------------------------------------------------------------------------- | ---------------------------------------------------- |
| [PageEditor.jsx](../client/src/shared/page-editor/PageEditor.jsx)           | 기존 페이지에서 모드 전환, 미리보기, 실행 취소, 저장 |
| [WordPressBlocks.jsx](../client/src/shared/page-editor/WordPressBlocks.jsx) | Gutenberg 기본 블록·툴바·설정 패널과 삽입 범위       |
| [content.mjs](../client/src/shared/page-editor/content.mjs)                 | 블록 해석, 원문 보존, 저장할 블록 검증               |
| [media.js](../client/src/shared/page-editor/media.js)                       | 기존 WordPress REST를 통한 사진 조회와 업로드        |
| [wordpress.jsx](../client/src/shared/wordpress.jsx)                         | 기존 페이지 읽기와 리비전 충돌 검사 값 전달          |

편집은 기존 `Page`에서 필요한 경우에만 불러온다. 수정하지 않은 블록은 원문과 공백을 재사용한다. 공개 본문과 편집은 기존 WordPress 페이지·미디어 API를 사용한다. 관리자 인증은 기존 WordPress 로그인 쿠키와 REST nonce를 사용하며, Express 라우터나 Sequelize 모델을 추가하지 않는다.

`npm ci`로 잠금 파일의 의존성을 설치한 뒤 `npm run build`로 화면을 빌드한다. `npm run test:page-editor`는 합성 본문으로 서식·사진 속성·원문 저장과 새 기능 블록 차단을 검사한다.

WordPress의 [기본 블록 패키지](https://developer.wordpress.org/block-editor/reference-guides/packages/packages-block-library/)와 [커스텀 편집기 안내](https://developer.wordpress.org/block-editor/how-to-guides/platform/custom-block-editor/)를 사용한다. Gutenberg 패키지는 GPL-2.0-or-later다.

## 화면 배치(2026-11-30)

`shared/Layout.jsx`는 로고·주요 메뉴·계정 메뉴·좌측 메뉴·현재 위치·하단을 모든 페이지에서 공유한다. `shared/site-navigation.js`는 화면 메뉴의 이름과 링크를 정의한다. `shared/components.jsx`의 Page는 제목/편집 버튼·WordPress 소개·각 페이지의 기존 기능 영역을 구분한다. Page와 PageEditor는 같은 `page-heading` 배치를 사용한다. `client/src/style.css`에서 폭·간격·그리드·작은 화면 배치를 수정한다.

강좌·공지·질문 목록은 공통 `data-table` 스타일을 쓰는 표로 배치한다. 각 페이지가 기존 자료와 선택 동작을 그대로 연결하며, 표를 위한 새 API나 범용 테이블 라이브러리는 사용하지 않는다. 강좌 상세는 소개와 강의 목록, 강의 시청은 영상과 설명으로 배치한다. 로그인/가입/비밀번호 찾기는 `page--form`, 내 정보는 `page--account`로 폭을 제한한다. 기능·API 호출·저장된 글/사진·관리자 권한 조건은 그대로다. 시안의 예시 강좌·글·사진을 실제 데이터로 저장하지 않는다.

배치 검증: 1440·768·390px의 격리 브라우저 검사 33개 통과. 가로 넘침, 강좌/영상 배치, 기존 검색·공지 수정·로그인·가입 항목 조건과 WordPress 편집 전후 좌표·저장·취소를 확인했다. 새 API·패키지·DB 변경은 없다. 변경 전 소스와 페이지 원문은 NAS `app/.local/backups/course-layout-20261130/`에 보관한다.

### 학원 관리 메뉴와 글자 크기

헤더의 **학원 관리**에 마우스를 올리거나 버튼을 누르면 관리 항목이 열린다. 키보드로는 버튼을 누른 뒤 Tab으로 항목을 선택하고 Escape로 닫는다. 선택한 항목은 관리 페이지의 제목과 브라우저 탭 제목에 표시된다. 관리 화면의 좌측 메뉴에서도 항목을 선택할 수 있다. 이메일 기능을 끄면 헤더와 좌측 메뉴 양쪽에서 메일 관리·메일 발송 항목이 숨겨진다.

`pages/manager/navigation.js`에서 관리 항목 이름과 주소·이메일 사용 조건·기본 항목을 정의한다. `ManagerMenu.jsx`는 헤더의 열기·닫기와 현재 항목 표시를, `ManagerPage.jsx`는 선택한 제목과 기능 컴포넌트 표시를 담당한다. `shared/Layout.jsx`의 좌측 메뉴도 같은 설정을 사용한다. 기존 `/manager?tab=...` 주소와 기능별 API는 그대로 사용한다. Layout을 공통 입력 부품에서 분리했으므로 Field·Form을 사용하는 화면이 관리자 메뉴까지 참조하지 않는다.

`client/src/style.css`가 메뉴·버튼·글자 크기·반응형 배치를 담당한다. 흰 바탕·짙은 적색 강조·직선 테두리를 사용한다. 기본 본문은 13px, 주요 메뉴는 15px, 계정 메뉴는 12px, 페이지 제목은 23px이다. WordPress 도구는 기존 편집 모듈에 유지한다. 이번 학원 스타일 적용 전 소스·공개 index·WordPress 페이지 원문은 NAS `app/.local/backups/traditional-academy-20261130/`에 보관한다.

메뉴 검증: 격리 Chrome 31개와 기존 원문 보존 Mocha 20개 통과. 세 화면 크기에서 메뉴 열기·항목 이동·제목·이메일 조건·일반 회원 메뉴 숨김·WordPress 편집 위치/저장/취소를 확인했다. 브라우저 오류와 예상 밖 API 요청은 없었다. 운영 데이터 변경 없이 합성 응답으로 검사했다.

학원 스타일 최종 검증: 빌드와 변경한 프론트 파일의 Prettier 검사, 격리 Chrome 44개, 원문 보존 Mocha 20개 통과. 1440·768·390px 화면, 표 목록·상세 선택, 기존 검색/수정 API, 가입 조건, 이메일 비활성화 메뉴, WordPress 편집 전후 위치·글꼴·폭, 좌측 메뉴/관리 메뉴/로그아웃의 미저장 이동 확인을 검사했다. 초기 Mocha 실행은 jsdom을 불러오는 준비 단계가 기본 제한 2초를 넘었으며, `npm run test:page-editor -- --timeout 10000`으로 다시 실행해 모두 통과했다. 브라우저 검사에는 실제 운영 DB 대신 합성 응답을 사용했으며 기존 서버·DB 통합 테스트는 다시 실행하지 않았다.
