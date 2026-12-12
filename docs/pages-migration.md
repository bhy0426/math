# 이전 페이지와 사진 보관본 복구하기

운영 전환은 완료됐다. 평소 개발·사이트 실행·글 수정에는 이관 작업이나 PHP가 필요 없다. 이전 설치의 자료를 새 환경에 복구할 때만 이 절차를 사용한다. Express는 `site_pages`에 편집 원문·공개용 HTML·공개 상태·수정 버전을 저장한다. `page_images`에는 보관함 이미지 정보가 들어간다. 회원·강좌·Q&A 테이블은 이관 대상에서 제외한다.

## 1. 원본 확보

이미 보관한 JSON과 사진 원본이 있으면 2절부터 진행한다. 원본을 다시 내보내야 할 때는 이전 배포본의 PHP 도구를 쓴다. 아래 예시는 NAS에 보관된 도구 경로다. 같은 파일이 [이전 Git 커밋](https://github.com/bhy0426/math/blob/67440c9cbf94f25aaa2078d7f863747746a5e0d4/scripts/export-wordpress-pages.php)에도 있다.

NAS의 `MathSite/app`에서 실행한다. 기존 페이지 편집과 사진 업로드를 잠시 중지하고 다른 관리자가 편집 중인지 확인한다. 이전 프론트 빌드·앱 버전·기존 Caddy 설정과 WordPress DB·uploads 백업을 보관한다. 계속 접근해야 하는 일반 학생 화면과 학원 업무 DB는 유지한다.

```sh
umask 077
mkdir -p .local/wordpress-export
../wordpress/bin/frankenphp php-cli ../releases/editor-20261212/scripts/export-wordpress-pages.php ../wordpress/public > .local/wordpress-export/pages.json
```

PHP는 이전 설치의 페이지와 보관함을 읽어 오는 이 명령에서만 사용한다. 기존 WordPress의 DB 읽기 API를 이용하며 쓰기 쿼리와 예약 작업은 차단한다. 원본 JSON은 초안과 미디어 정보를 포함하므로 비공개로 보관한다.

내보내는 대상은 연결된 페이지 6개와 보관함의 JPEG·PNG·WebP·GIF·AVIF다. 이미지 번호·대체 설명·캡션·크기별 파일 URL과 실제 파일의 SHA-256이 포함된다. 비밀번호로 잠긴 페이지, 비공개 글에 속한 이미지, 보관함과 대응하지 않는 이미지가 발견되면 중단한다. 공개 범위를 확인한 후 다시 내보낸다.

## 2. 전달 및 검증

이관할 호스트로 JSON과 WordPress uploads 폴더를 전달한다. 아래 예시는 같은 NAS에서 원본 파일을 읽는 경우다. 다른 호스트에서는 `MEDIA`에 복사본 경로를 넣는다.

```sh
MANIFEST=.local/wordpress-export/pages.json
MEDIA=../wordpress/public/wp-content/uploads
node scripts/import-page-archive.js "$MANIFEST" "$MEDIA"
```

기본 명령은 원본 이미지 체크섬을 확인하고 건수만 출력한다. `.env`는 대상 Express DB 설정을 사용한다. 쓰기 전 대상 환경과 백업을 확인하고 평소의 스키마 초기화 절차로 새 두 테이블을 준비한다. 여러 앱 인스턴스가 있으면 동일한 영속 파일 저장소를 사용해야 한다.

```sh
node scripts/import-page-archive.js "$MANIFEST" "$MEDIA" --apply
node scripts/import-page-archive.js "$MANIFEST" "$MEDIA" --verify
```

`--apply`는 파일을 임시 디렉터리에서 검증한 뒤 묶음으로 이동하고 페이지와 이미지 레코드를 하나의 DB 트랜잭션으로 반영한다. 기존 레코드가 다른 내용을 가지면 중단한다. 같은 원본으로 재실행할 수 있다. DB 커밋 직전 프로세스가 멈춘 경우 완성된 파일 묶음이 남을 수 있으며 동일한 JSON과 파일로 재시도한다. 원본 WordPress는 보존된다.

이전 이미지의 영속 저장 위치는 기본 `.local/page-media/legacy`이고 `PAGE_LEGACY_MEDIA_DIR`로 지정할 수 있다. 원본 uploads와 별도 디렉터리를 사용한다. 학생 브라우저는 예전 `/wp-content/uploads/…` 주소를 계속 쓸 수 있다. 새 업로드와 이관 파일을 애플리케이션 배포본 교체 시 지우지 않는다.

`--verify`는 원문·공개 HTML·상태·수정 버전, 이미지 메타데이터, 이관 파일의 바이트와 DB 건수를 스냅샷과 비교한다. 이관 후 새 편집이나 사진 업로드가 시작되면 값이 달라지는 것이 정상이다.

## 3. 트래픽 전환과 복귀

1. 별도 주소나 로컬 포트에서 `/api/pages/:slug`의 공개 본문과 기존 이미지 URL을 대조한다. 초안은 공개 API에서 404여야 한다. 관리자 권한으로 편집·저장·미리보기, 일반 학생의 변경 거부와 동시 저장 충돌을 격리 환경에서 확인한다.
2. 새 프론트와 Express를 함께 전환한다. 엣지 프록시는 `/api/pages/…`와 `/wp-content/uploads/…`를 Express로 보낸다. 브라우저가 `/wp-admin`, `/wp-json`, `/wp-includes`에 편집 요청이나 스타일 요청을 보내지 않는지 확인한다. 이전 편집기로 쓰기가 다시 열리지 않게 한다.
3. 편집을 다시 열기 직전 `--verify`를 실행한다. 복귀가 필요하고 이관 이후 편집·업로드가 없으면 백업해 둔 프론트·서버·프록시 설정으로 함께 되돌린다.
4. 이미 새 편집·사진이 있으면 두 시스템의 편집을 멈추고 Express의 두 테이블과 새 이미지 파일을 백업한다. 변경을 보존해 이전 편집 환경에 반영하고 화면을 대조한 뒤 복귀한다. 이전 DB 백업을 운영 학원 DB 전체에 덮어쓰면 이 기간의 회원·강좌 변경까지 소실될 수 있다.
