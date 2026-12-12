import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './shared/auth';
import '@wordpress/block-library/build-style/style.css';
import './style.css';
import './shared/controls.css';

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
