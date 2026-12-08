import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import HomePage from './pages/HomePage';
import ListingPage from './pages/ListingPage';
import CompanionProfilePage from './pages/CompanionProfilePage';
import { ForgotPasswordPage, LoginPage, RegisterPage, VerifyAccountPage } from './pages/AuthPages';
import BecomePartnerPage from './pages/BecomePartnerPage';
import CustomerDashboard from './pages/CustomerDashboard';
import PartnerDashboard from './pages/PartnerDashboard';
import MessagesPage from './pages/MessagesPage';
import AdminDashboard from './pages/AdminDashboard';
import PlansPage from './pages/PlansPage';
import { ContactPage, HowItWorksPage, PrivacyPage, SafetyPage, TermsPage } from './pages/StaticPages';

function RouteMeta() {
  const { pathname } = useLocation();

  useEffect(() => {
    const map = [
      { match: /^\/$/, title: 'Find Me — Verified Social Companionship Across India' },
      { match: /^\/rent-a-girlfriend/, title: 'Find a Girlfriend | Find Me' },
      { match: /^\/rent-a-boyfriend/, title: 'Find a Boyfriend | Find Me' },
      { match: /^\/explore/, title: 'Explore Companions & Cities | Find Me' },
      { match: /^\/city\//, title: 'City Companions | Find Me' },
      { match: /^\/companion\//, title: 'Companion Profile | Find Me' },
      { match: /^\/login/, title: 'Login | Find Me' },
      { match: /^\/register/, title: 'Create Account | Find Me' },
      { match: /^\/verify-account/, title: 'Verify Account | Find Me' },
      { match: /^\/forgot-password|^\/reset-password/, title: 'Reset Password | Find Me' },
      { match: /^\/become-a-partner/, title: 'Become a Companion Partner | Find Me' },
      { match: /^\/safety/, title: 'Safety Guidelines | Find Me' },
      { match: /^\/how-it-works/, title: 'How It Works | Find Me' },
      { match: /^\/terms/, title: 'Terms of Service | Find Me' },
      { match: /^\/privacy/, title: 'Privacy Policy | Find Me' },
      { match: /^\/contact/, title: 'Contact Support | Find Me' },
      { match: /^\/dashboard/, title: 'My Dashboard | Find Me' },
      { match: /^\/partner-dashboard/, title: 'Partner Hub | Find Me' },
      { match: /^\/messages/, title: 'Messages | Find Me' },
      { match: /^\/plans|^\/subscription/, title: 'Subscription Plans | Find Me' },
      { match: /^\/admin/, title: 'Admin Console | Find Me' },
    ];
    const found = map.find((item) => item.match.test(pathname));
    document.title = found ? found.title : 'Find Me — Social Companionship';
  }, [pathname]);

  return null;
}

function ProtectedRoute({ children, roles }) {
  const { user, session, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="p-16 text-center text-slate-400">Loading...</div>;
  if (!session || !user) {
    return <Navigate to="/login" state={{ from: `${location.pathname}${location.search}` }} replace />;
  }
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

function PublicOnlyRoute({ children }) {
  const { user, session, loading } = useAuth();
  if (loading) return <div className="p-16 text-center text-slate-400">Loading...</div>;
  if (session && user) {
    const dest =
      user.role === 'admin' ? '/admin' : user.role === 'companion' ? '/partner-dashboard' : '/dashboard';
    return <Navigate to={dest} replace />;
  }
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <RouteMeta />
        <div className="flex min-h-screen flex-col">
          <Navbar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/rent-a-girlfriend" element={<ListingPage defaultGender="female" />} />
              <Route path="/rent-a-boyfriend" element={<ListingPage defaultGender="male" />} />
              <Route path="/explore" element={<ListingPage />} />
              <Route path="/city/:slug" element={<ListingPage />} />
              <Route path="/companion/:id" element={<CompanionProfilePage />} />

              <Route
                path="/login"
                element={
                  <PublicOnlyRoute>
                    <LoginPage />
                  </PublicOnlyRoute>
                }
              />
              <Route
                path="/register"
                element={
                  <PublicOnlyRoute>
                    <RegisterPage />
                  </PublicOnlyRoute>
                }
              />
              <Route
                path="/verify-account"
                element={
                  <ProtectedRoute>
                    <VerifyAccountPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ForgotPasswordPage />} />

              <Route path="/become-a-partner" element={<BecomePartnerPage />} />
              <Route path="/safety" element={<SafetyPage />} />
              <Route path="/how-it-works" element={<HowItWorksPage />} />
              <Route path="/plans" element={<PlansPage />} />
              <Route path="/subscription" element={<Navigate to="/plans" replace />} />
              <Route path="/terms" element={<TermsPage />} />
              <Route path="/privacy" element={<PrivacyPage />} />
              <Route path="/contact" element={<ContactPage />} />

              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <CustomerDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/partner-dashboard"
                element={
                  <ProtectedRoute roles={['companion', 'admin']}>
                    <PartnerDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/messages"
                element={
                  <ProtectedRoute>
                    <MessagesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/messages/:bookingId"
                element={
                  <ProtectedRoute>
                    <MessagesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin"
                element={
                  <ProtectedRoute roles={['admin']}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
          <Footer />
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}
