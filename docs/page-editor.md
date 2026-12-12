# 기존 페이지에서 글과 사진 편집하기

원장 계정으로 기존 화면의 **페이지 편집**을 연다. 메인·소개·강좌 목록·공지·로그인·가입 화면이 같은 편집기를 쓴다. 학생의 시청 권한, 강좌 등록, 로그인 등 업무 기능은 각 화면의 기존 라우터가 처리한다.

| 바꾸려는 부분    | 파일                                                                                                                    | 역할                                            |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| 공통 화면과 버튼 | [components.jsx](../client/src/shared/components.jsx)                                                                   | 같은 화면에서 보기와 편집 전환                  |
| 공개 본문        | [page-content.jsx](../client/src/shared/page-content.jsx)                                                               | 공개된 페이지의 제목·HTML 표시                  |
| 편집 순서        | [PageEditor.jsx](../client/src/shared/page-editor/PageEditor.jsx)                                                       | 제목·본문 편집, 미리보기, 저장, 취소            |
| 블록과 도구      | [WordPressBlocks.jsx](../client/src/shared/page-editor/WordPressBlocks.jsx)                                             | Gutenberg 기본 글·사진 도구 연결                |
| 블록 원문        | [content.mjs](../client/src/shared/page-editor/content.mjs)                                                             | 미수정 블록 보존과 기능 버튼 제약               |
| 사진 선택과 편집 | [media.js](../client/src/shared/page-editor/media.js) · [ImageCrop.jsx](../client/src/shared/page-editor/ImageCrop.jsx) | 사진 목록·업로드, 자르기·회전한 사본 저장       |
| 저장 API         | [routes.js](../src/modules/pages/routes.js) → [service.js](../src/modules/pages/service.js)                             | 학원 세션과 원장 권한 확인, 게시·버전 충돌 처리 |
| 공개용 HTML      | [content.js](../src/modules/pages/content.js)                                                                           | 허용한 태그·서식으로 공개 본문 생성             |
| 사진 저장        | [media.js](../src/modules/pages/media.js)                                                                               | JPG·PNG·GIF·WebP 파일과 크기·대체 문구 기록     |

**예시** 원장님이 학원 소개 문구를 고치면 Gutenberg가 문단 원문을 만들고 `PUT /api/pages/info`로 보낸다. Express가 저장에 성공하면 같은 화면이 `GET /api/pages/info`를 다시 읽는다. 서버를 재시작할 필요가 없다. 같은 페이지를 두 사람이 열면 먼저 저장한 편집만 반영하고, 뒤의 요청에 409를 반환해 작성 중인 내용을 보존한다.

문단·제목·사진·목록 등 본문 블록과 기존 버튼의 문구를 편집할 수 있다. 새 기능 버튼 추가와 기존 버튼의 목적지 변경은 제한한다. 공개·초안 상태는 DB에 저장하고 초안 본문은 공개 API에서 404로 응답한다. 사진을 먼저 올린 뒤 편집을 취소해도 사진 라이브러리에는 파일이 남는다.

기존 WordPress의 원문과 사진은 [이관과 복구](pages-migration.md)에서 다룬다. Gutenberg 패키지 설치는 `npm ci`, 편집기 테스트는 `npm run test:page-editor`로 실행한다. 화면용 블록 패키지의 라이선스는 기존과 동일하다. [Gutenberg 기본 블록](https://developer.wordpress.org/block-editor/reference-guides/packages/packages-block-library/)

## 메인에서 영역별로 수정하기

원장 권한이 있는 계정으로 메인에 들어가면 각 영역에 수정 버튼이 보인다. 하나씩 열어 화면에서 미리 보고 **저장**하면, 다음에 메인을 여는 사람부터 변경된 구성을 본다. **취소**하면 직전 저장 상태로 돌아간다. 사진을 먼저 업로드했다면 취소해도 보관함에는 남는다.

| 영역 | 원장이 설정하는 내용 | 유지하는 규칙 |
| --- | --- | --- |
| 배너 | 1~6장, 순서, 상단 문구·제목·강조 문구·설명, 사진 업로드·선택, 버튼 문구와 연결 메뉴, 자동 넘김 | 기존 메뉴 네 곳만 연결한다. 한 장이면 넘김 도구가 없다. 두 장 이상이면 이전·다음과 방향키를 쓸 수 있다. 자동 재생 시 7초마다 바뀌며 마우스를 올리거나 수정 중이면 멈춘다. |
| 바로가기 | 네 메뉴의 이름과 설명, 표시 순서 | 아이콘과 목적지는 함께 이동한다. |
| 강좌 목록 | 제목과 표시 개수 1~4개 | 실제 강좌와 시청 권한은 기존 강좌 API를 따른다. 원장은 비공개 강좌도 확인한다. |
| 공지 목록 | 제목과 표시 개수 1~6개 | 공지 본문과 고정 순서는 공지사항에서 관리한다. |
| 안내 본문 | 기존 **페이지 편집**으로 글과 사진 수정 | Gutenberg의 공개 및 초안 상태와 버전을 그대로 유지한다. |

[HomePage](../client/src/pages/HomePage.jsx)가 저장한 구성과 수정 중인 사본을 구분한다. [Banner](../client/src/pages/home/Banner.jsx)가 넘김을 처리하고 [SectionEditor](../client/src/pages/home/SectionEditor.jsx)가 영역별 입력과 저장을 맡는다. [입력 규칙](../shared/home-sections.mjs)과 [사진 보관함](../client/src/shared/page-editor/media.js)을 재사용한다.

기존 `/api/pages/:slug`에서 `home-sections`는 메인 배치 설정으로 사용한다. `GET`은 공개 설정 `sections`와 버전 `revision`을 응답한다. 최초 저장 전에는 기본 화면과 버전 0을 반환한다. `GET /api/pages/home-sections/edit`은 원장의 편집용 값을 반환한다. 원장이 `PUT /api/pages/home-sections`로 제목 `메인 영역`, JSON 문자열 `content`, 현재 `revision`, 상태 `publish`를 보내면 Express가 값과 사진을 확인하고 `site_pages`에 저장한다. 버전이 달라지면 409로 중단한다. 작성한 문구를 보관하고 새로고침해 최신 설정을 확인한다. 회원 정보나 강좌·공지 원본은 이 설정에 넣지 않는다. 기존 안내 본문은 `home` 행에 별도로 저장된다.
