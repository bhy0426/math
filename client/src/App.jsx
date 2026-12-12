import { Link, Route, Routes } from 'react-router-dom';
import { Page } from './shared/components';
import Layout from './shared/Layout';
import { RequireUser } from './shared/auth';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ResetPage from './pages/ResetPage';
import ProfilePage from './pages/ProfilePage';
import CoursesPage from './pages/courses/CoursesPage';
import LecturePage from './pages/courses/LecturePage';
import BoardsPage from './pages/BoardsPage';
import NotificationsPage from './pages/NotificationsPage';
import InfoPage from './pages/InfoPage';
import ManagerPage from './pages/manager/ManagerPage';

export default function App() {
    return (
        <Layout>
            <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/reset" element={<ResetPage />} />
                <Route path="/info" element={<InfoPage />} />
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
