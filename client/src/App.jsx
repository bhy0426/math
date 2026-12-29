import { Link, Route, Routes, useSearchParams } from 'react-router-dom';
import { Page } from './shared/components';
import Layout from './shared/Layout';
import { RequireUser } from './shared/auth';
import HomePage from './pages/HomePage';
import SearchPage from './pages/SearchPage';
import { adminLoginPage } from '../../shared/login-paths.mjs';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ResetPage from './pages/ResetPage';
import ProfilePage from './pages/ProfilePage';
import CoursesPage from './pages/courses/CoursesPage';
import LecturePage from './pages/courses/LecturePage';
import BoardsPage from './pages/BoardsPage';
import NotificationsPage from './pages/NotificationsPage';
import InfoPage from './pages/InfoPage';
import QnaPage from './pages/QnaPage';
import TeacherPage from './pages/TeacherPage';
import { teacherLink } from '../../shared/banner-links.mjs';
import ManagerPage from './pages/manager/ManagerPage';

function MainPage() {
    const [params] = useSearchParams();
    const term = params.get('q')?.trim();
    return term ? <SearchPage term={term} /> : <HomePage />;
}

export default function App() {
    return (
        <Layout>
            <Routes>
                <Route path="/" element={<MainPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path={adminLoginPage} element={<LoginPage admin />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/reset" element={<ResetPage />} />
                <Route path="/info" element={<InfoPage />} />
                <Route path="/info/qna" element={<QnaPage />} />
                <Route path={teacherLink.to} element={<TeacherPage />} />
                <Route
                    path="/user"
                    element={
                        <RequireUser>
                            <ProfilePage />
                        </RequireUser>
                    }
                />
                <Route
                    path="/courses"
                    element={
                        <RequireUser>
                            <CoursesPage />
                        </RequireUser>
                    }
                />
                <Route
                    path="/courses/:courseId"
                    element={
                        <RequireUser>
                            <CoursesPage />
                        </RequireUser>
                    }
                />
                <Route
                    path="/courses/:courseId/lectures/:lectureId"
                    element={
                        <RequireUser>
                            <LecturePage />
                        </RequireUser>
                    }
                />
                <Route
                    path="/boards"
                    element={
                        <RequireUser>
                            <BoardsPage />
                        </RequireUser>
                    }
                />
                <Route
                    path="/notifications"
                    element={
                        <RequireUser>
                            <NotificationsPage />
                        </RequireUser>
                    }
                />
                <Route
                    path="/manager"
                    element={
                        <RequireUser admin>
                            <ManagerPage />
                        </RequireUser>
                    }
                />
                <Route
                    path="*"
                    element={
                        <Page title="페이지를 찾을 수 없습니다">
                            <Link to="/">메인으로</Link>
                        </Page>
                    }
                />
            </Routes>
        </Layout>
    );
}
