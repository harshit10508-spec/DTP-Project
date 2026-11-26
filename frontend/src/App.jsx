import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';

import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import DashboardPage from './pages/DashboardPage';
import MoisturePage from './pages/MoisturePage';
import IrrigationPage from './pages/IrrigationPage';
import AnimalDetectionPage from './pages/AnimalDetectionPage';
import WeatherPage from './pages/WeatherPage';
import NotificationsPage from './pages/NotificationsPage';
import AnalyticsPage from './pages/AnalyticsPage';
import FarmManagementPage from './pages/FarmManagementPage';
import DevicesPage from './pages/DevicesPage';
import SettingsPage from './pages/SettingsPage';

export default function App() {
  return (
    <LanguageProvider>
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route path="/signin" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route
            path="/"
            element={<Layout />}
          >
            <Route index element={<DashboardPage />} />
            <Route path="moisture" element={<ProtectedRoute><MoisturePage /></ProtectedRoute>} />
            <Route path="irrigation" element={<ProtectedRoute><IrrigationPage /></ProtectedRoute>} />
            <Route path="animal-detection" element={<ProtectedRoute><AnimalDetectionPage /></ProtectedRoute>} />
            <Route path="weather" element={<ProtectedRoute><WeatherPage /></ProtectedRoute>} />
            <Route path="notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
            <Route path="analytics" element={<ProtectedRoute><AnalyticsPage /></ProtectedRoute>} />
            <Route path="farms" element={<ProtectedRoute><FarmManagementPage /></ProtectedRoute>} />
            <Route path="devices" element={<ProtectedRoute><DevicesPage /></ProtectedRoute>} />
            <Route path="settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
    </LanguageProvider>
  );
}

