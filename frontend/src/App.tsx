import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import {
  AdminRoute,
  ProtectedLayout,
  PublicOnlyRoute,
} from './components/RouteGuards';
import { AuthProvider } from './context/AuthContext';
import { AdminEventsPage } from './pages/AdminEventsPage';
import { EventsPage } from './pages/EventsPage';
import { LoginPage } from './pages/LoginPage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { RegisterPage } from './pages/RegisterPage';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>

      <Route element={<ProtectedLayout />}>
        <Route path="/" element={<EventsPage />} />
        <Route path="/bookings" element={<MyBookingsPage />} />
        <Route element={<AdminRoute />}>
          <Route path="/admin" element={<AdminEventsPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
