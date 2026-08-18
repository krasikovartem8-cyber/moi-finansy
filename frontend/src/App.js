import React, { lazy, Suspense } from 'react';
import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider, useAuth } from './context/AuthContext';
import FloatingAI from './components/FloatingAI';
import PlanGate from './components/PlanGate';

// Критичные страницы (первый экран) — без lazy
import Landing from './pages/Landing';
import Auth from './pages/Auth';

// Остальные страницы — lazy для уменьшения начального бандла
const Dashboard = lazy(() => import('./pages/Dashboard'));
const AIAssistant = lazy(() => import('./pages/AIAssistant'));
const Transactions = lazy(() => import('./pages/Transactions'));
const Goals = lazy(() => import('./pages/Goals'));
const Receipts = lazy(() => import('./pages/Receipts'));
const Banks = lazy(() => import('./pages/Banks'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Settings = lazy(() => import('./pages/Settings'));
const Pricing = lazy(() => import('./pages/Pricing'));
const PricingSuccess = lazy(() => import('./pages/PricingSuccess'));

const PageLoader = () => (
  <div className="min-h-screen bg-[#030712] flex items-center justify-center">
    <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
  </div>
);

// Protected Route Component
const ProtectedRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  
  if (loading) {
    return (
      <div className="min-h-screen bg-[#030712] flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }
  
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  
  return children;
};

// Public Route (redirect to dashboard if already authenticated)
const PublicRoute = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  
  if (loading) {
    return (
      <div className="min-h-screen bg-[#030712] flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }
  
  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }
  
  return children;
};

function FloatingAIWrapper() {
  const { isAuthenticated, language } = useAuth();
  const location = useLocation();
  if (!isAuthenticated) return null;
  if (location.pathname === '/dashboard/ai') return null;
  return <FloatingAI language={language} />;
}

function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<PublicRoute><Auth /></PublicRoute>} />
        <Route path="/register" element={<PublicRoute><Auth /></PublicRoute>} />
        
        {/* Protected Routes (lazy-loaded) */}
        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/dashboard/ai" element={<ProtectedRoute><AIAssistant /></ProtectedRoute>} />
        <Route path="/dashboard/transactions" element={<ProtectedRoute><Transactions /></ProtectedRoute>} />
        <Route path="/dashboard/goals" element={<ProtectedRoute><Goals /></ProtectedRoute>} />
        <Route path="/dashboard/receipts" element={<ProtectedRoute><PlanGate minPlan="standard" featureName={<span>Загрузка и распознавание чеков</span>}><Receipts /></PlanGate></ProtectedRoute>} />
        <Route path="/dashboard/banks" element={<ProtectedRoute><Banks /></ProtectedRoute>} />
        <Route path="/dashboard/analytics" element={<ProtectedRoute><PlanGate minPlan="standard" featureName={<span>Полная аналитика финансов</span>}><Analytics /></PlanGate></ProtectedRoute>} />
        <Route path="/dashboard/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
        <Route path="/pricing" element={<ProtectedRoute><Pricing /></ProtectedRoute>} />
        <Route path="/pricing/success" element={<ProtectedRoute><PricingSuccess /></ProtectedRoute>} />
        
        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
        <FloatingAIWrapper />
        <Toaster 
          position="top-right"
          toastOptions={{
            style: {
              background: '#0B0F19',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              color: '#fff',
            },
          }}
        />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
