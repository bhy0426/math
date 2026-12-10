import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './shared/auth';
import './style.css';

// WordPress 블록 편집기로 쓴 페이지 본문의 기본 모양(버튼, 열, 이미지 등). nginx가 WordPress에서 제공한다.
document.head.prepend(
    Object.assign(document.createElement('link'), {
        rel: 'stylesheet',
        href: '/wp-includes/css/dist/block-library/style.min.css',
    }),
);

// 미저장 편집 중 앞/뒤로 가기와 화면 이동도 확인할 수 있게 한다.
const router = createBrowserRouter([
    {
        path: '*',
        element: (
            <AuthProvider>
                <App />
            </AuthProvider>
        ),
    },
]);
createRoot(document.getElementById('root')).render(<RouterProvider router={router} />);
