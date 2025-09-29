import { Switch, Route, Redirect } from "wouter";
import AuthPage from "./pages/AuthPage";
import Dashboard from "./pages/Dashboard";
import CertificatesPage from "./pages/CertificatesPage";
import CertificationOfferingsPage from "./pages/CertificationOfferingsPage";
import VideosPage from "./pages/VideosPage";
import CompaniesPage from "./pages/CompaniesPage";
import { DashboardLayout } from "./components/ui/layout/DashboardLayout";
import EmployeesPage from "./pages/EmployeesPage";
import CompanyCertificatesPage from "./pages/CompanyCertificatesPage";
import TrainingSessionsPage from "./pages/TrainingSessionsPage";
import TrainingCompletionPage from "./pages/TrainingCompletionPage";
import SettingsPage from "./pages/SettingsPage";
import ActivityLogsPage from "./pages/ActivityLogsPage";
import AdminCourses from "./pages/lms/AdminCourses";
import MyCourses from "./pages/lms/MyCourses";
import CoursePlayer from "./pages/lms/CoursePlayer";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { useAuth } from "./hooks/use-auth";
import { ChangePasswordModal } from "./components/ChangePasswordModal";
import { useState, useEffect } from "react";

function App() {
  const { user, isLoading, refetchUser } = useAuth();
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  // Check if user needs to change password
  useEffect(() => {
    console.log('Password modal effect triggered:', { 
      user: user ? 'logged in' : 'not logged in',
      mustChangePassword: user?.mustChangePassword,
      showPasswordModal 
    });
    if (user?.mustChangePassword) {
      console.log('Setting password modal to show');
      setShowPasswordModal(true);
    } else {
      console.log('Setting password modal to hide');
      setShowPasswordModal(false);
    }
  }, [user?.mustChangePassword, user?.id]); // Add user.id to prevent effect from running on same user

  const handlePasswordChanged = async () => {
    console.log('handlePasswordChanged called - forcing user data refresh');
    setShowPasswordModal(false);
    
    // Force an immediate refetch with cache invalidation
    try {
      const result = await refetchUser();
      console.log('User data after password change:', result.data);
      
      // Double check - if still showing mustChangePassword after refresh, log error
      if (result.data?.mustChangePassword) {
        console.error('WARNING: User still showing mustChangePassword=true after password change!');
        console.error('This indicates the server session or database was not updated properly.');
        
        // Force another refresh after a longer delay
        setTimeout(async () => {
          console.log('Attempting secondary refresh...');
          const secondResult = await refetchUser();
          console.log('Secondary refresh result:', secondResult.data);
        }, 1000);
      } else {
        console.log('SUCCESS: Password change properly cleared mustChangePassword flag');
      }
    } catch (error) {
      console.error('Error refreshing user data after password change:', error);
    }
  };

  // Show auth page if not logged in
  if (!user && !isLoading) {
    return (
      <Switch>
        <Route path="/auth" component={AuthPage} />
        <Route>
          <Redirect to="/auth" />
        </Route>
      </Switch>
    );
  }

  // Main app layout for authenticated users
  return (
    <>
      <ChangePasswordModal 
        isOpen={showPasswordModal}
        onPasswordChanged={handlePasswordChanged}
      />
      <Switch>
      <Route path="/auth">
        {user ? <Redirect to="/" /> : <AuthPage />}
      </Route>

      <Route>
        <ProtectedRoute>
          <DashboardLayout>
            <Switch>
              <Route path="/" component={Dashboard} />
              <Route path="/certificates" component={CertificatesPage} />
              <Route path="/videos" component={VideosPage} />
              <Route path="/settings" component={SettingsPage} />
              <Route path="/lms/my-courses" component={MyCourses} />
              <Route path="/lms/course-player/:assignmentId" component={CoursePlayer} />

              {(user?.role === "master_admin" || user?.role === "company_admin" || user?.role === "company_view_only") && (
                <>
                  <Route path="/employees" component={EmployeesPage} />
                  <Route path="/training-sessions" component={TrainingSessionsPage} />
                  <Route path="/certification-offerings" component={CertificationOfferingsPage} />
                  <Route path="/companies/:companyId/certificates" component={CompanyCertificatesPage} />
                </>
              )}

              {(user?.role === "master_admin" || user?.role === "company_admin") && (
                <>
                  <Route path="/training-sessions/:id/complete" component={TrainingCompletionPage} />
                  <Route path="/activity-logs" component={ActivityLogsPage} />
                  <Route path="/lms/admin-courses" component={AdminCourses} />
                </>
              )}

              {user?.role === "master_admin" && (
                <>
                  <Route path="/companies" component={CompaniesPage} />
                </>
              )}

              <Route>
                <Redirect to="/" />
              </Route>
            </Switch>
          </DashboardLayout>
        </ProtectedRoute>
      </Route>
    </Switch>
    </>
  );
}

export default App;