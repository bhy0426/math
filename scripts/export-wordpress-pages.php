<?php
// 이전 WordPress 설치에서 한 번만 실행한다. 사용자·세션·로그인 정보는 내보내지 않는다.
if (PHP_SAPI !== 'cli' || $argc !== 2) {
    exit(1);
}
$wpRoot = realpath($argv[1]);
if (!$wpRoot || !is_file("$wpRoot/wp-load.php")) {
    fwrite(STDERR, "WordPress 설치 경로를 확인하세요.\n");
    exit(1);
}
define('DISABLE_WP_CRON', true);
define('WP_HTTP_BLOCK_EXTERNAL', true);
define('DISALLOW_FILE_MODS', true);
// WordPress가 시작하면서 옵션·캐시를 갱신하려 해도 원본 DB를 수정하지 않는다.
$GLOBALS['wp_filter']['query'][PHP_INT_MAX][] = [
    'function' => static function ($query) {
        return preg_match('/^\s*(SELECT|SHOW|DESCRIBE|SET\s+(?:NAMES|(?:SESSION\s+)?sql_mode))\b/i', $query)
            ? $query : '';
    },
    'accepted_args' => 1,
];
require "$wpRoot/wp-load.php";

function legacy_url(string $file): string {
    return '/wp-content/uploads/' . implode('/', array_map('rawurlencode', explode('/', $file)));
}

$pages = [];
foreach (['home', 'info', 'courses', 'boards', 'login', 'register'] as $slug) {
    $page = get_page_by_path($slug, OBJECT, 'page');
    if (!$page || $page->post_password !== '' ||
        !in_array($page->post_status, ['publish', 'private', 'draft'], true)) {
        throw new RuntimeException("이관할 수 없는 페이지 상태: $slug");
    }
    $pages[] = [
        'slug' => $slug, 'title' => $page->post_title, 'content' => $page->post_content,
        'html' => apply_filters('the_content', $page->post_content), 'status' => $page->post_status,
    ];
}

$images = [];
$registered = [];
$uploads = realpath(wp_get_upload_dir()['basedir']);
if (!$uploads || !is_dir($uploads)) {
    throw new RuntimeException('WordPress uploads 폴더가 없습니다.');
}
$attachments = get_posts([
    'post_type' => 'attachment', 'post_status' => 'inherit', 'post_mime_type' => 'image',
    'numberposts' => -1, 'orderby' => 'ID', 'order' => 'ASC',
]);
$mimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
foreach ($attachments as $item) {
    if (!in_array($item->post_mime_type, $mimeTypes, true)) {
        continue;
    }
    $parent = $item->post_parent ? get_post($item->post_parent) : null;
    if ($item->post_password !== '' || ($parent && ($parent->post_password !== '' || $parent->post_status !== 'publish'))) {
        throw new RuntimeException("공개 여부를 먼저 확인해야 하는 이미지: $item->ID");
    }
    $file = get_post_meta($item->ID, '_wp_attached_file', true);
    if (!is_string($file) || $file === '' || !is_file("$uploads/$file")) {
        throw new RuntimeException("이미지 파일을 확인하세요. attachment ID $item->ID");
    }
    $registered[$file] = true;
    $meta = wp_get_attachment_metadata($item->ID) ?: [];
    $folder = dirname($file) === '.' ? '' : dirname($file) . '/';
    if (!empty($meta['original_image'])) {
        $registered[$folder . $meta['original_image']] = true;
    }
    foreach ((array)get_post_meta($item->ID, '_wp_attachment_backup_sizes', true) as $backup) {
        if (!empty($backup['file'])) {
            $registered[$folder . $backup['file']] = true;
        }
    }
    $sizes = [];
    foreach (($meta['sizes'] ?? []) as $name => $size) {
        $registered[$folder . $size['file']] = true;
        $sizes[$name] = [
            'url' => legacy_url($folder . $size['file']),
            'width' => (int)$size['width'], 'height' => (int)$size['height'],
        ];
    }
    $images[] = [
        'id' => (int)$item->ID, 'url' => legacy_url($file), 'mime' => $item->post_mime_type,
        'title' => $item->post_title, 'caption' => $item->post_excerpt,
        'alt' => (string)get_post_meta($item->ID, '_wp_attachment_image_alt', true),
        'width' => $meta['width'] ?? null, 'height' => $meta['height'] ?? null, 'sizes' => (object)$sizes,
    ];
}

// 기존 원본과 리사이즈 버전을 보존한다. 출처 모르는 파일을 새 공개 경로로 복사하지 않는다.
$files = [];
$walker = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($uploads, FilesystemIterator::SKIP_DOTS));
foreach ($walker as $file) {
    $relative = str_replace(DIRECTORY_SEPARATOR, '/', substr($file->getPathname(), strlen($uploads) + 1));
    if ($file->isLink() || !$file->isFile() || preg_match('#(?:^|/)\.#', $relative) ||
        !preg_match('/\.(?:avif|gif|jpe?g|png|webp)$/i', $relative)) {
        continue;
    }
    if (!isset($registered[$relative])) {
        throw new RuntimeException('보관함에 등록되지 않은 이미지가 있습니다. 공개 범위를 먼저 확인하세요.');
    }
    $files[$relative] = hash_file('sha256', $file->getPathname());
}
ksort($files);
echo json_encode(['version' => 1, 'pages' => $pages, 'images' => $images, 'files' => (object)$files],
    JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), "\n";
