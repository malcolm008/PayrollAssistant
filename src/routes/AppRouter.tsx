import {
  Navigate,
  Route,
  Routes,
  useNavigate,
} from "react-router-dom";

import { useAuth } from "../hooks/useAuth";
import { AuthLayout } from "../layouts/AuthLayout";
import { AppLayout } from "../layouts/AppLayout";
import { CompanySelectPage } from "../pages/auth/CompanySelectPage";
import { LoginPage } from "../pages/auth/LoginPage";
import { ResetPasswordPage } from "../pages/auth/ResetPasswordPage";
import { OwnerConsolePage } from "../pages/owner/OwnerConsolePage";
import { OwnerLoginPage } from "../pages/owner/OwnerLoginPage";
import { DashboardPage } from "../pages/DashboardPage";
import { EmployeesPage } from "../pages/employees/EmployeesPage";
import SettingsPage from "../pages/settings/SettingsPage";
import { PayrollPage } from "../pages/payroll/PayrollPage";
import { PayrollInputPage } from "../pages/payroll/PayrollInputPage";
import { PayrollRegistrationPage } from "../pages/payroll/PayrollRegistrationPage";
import { AttendancePage } from "../pages/attendance/AttendancePage";
import ReportsPage from "../pages/reports/ReportsPage";
import { AdvancesPage } from "../pages/advances/AdvancesPage";
import { AdvanceTypesPage } from "../pages/advances/AdvanceTypesPage";
import LoansPage from "../pages/loans/LoansPage";
import { EmploymentTypesPage } from "../pages/settings/company/EmploymentTypesPage";
import { LeaveTypesPage } from "../pages/settings/leave-types/LeaveTypesPage";
import { LoanTypesPage } from "../pages/settings/loan-types/LoanTypesPage";
import { DepartmentsPage } from "../pages/settings/departments/DepartmentsPage";
import { BanksPage } from "../pages/settings/banking/BanksPage";
import EmployeeTerminationPage from "../pages/employees/EmployeeTerminationPage";
import PayrollPeriodPage from "../pages/payroll/PayrollPeriodPage";
import { Spinner } from "../components/ui/Spinner";
import { isSystemAdmin } from "../lib/permissions";

function ProtectedRoute({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-bg)]">
        <Spinner size={24} />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/company" replace />;
  }

  return children;
}

function AdminRoute({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-bg)]">
        <Spinner size={24} />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/company" replace />;
  }

  if (!isSystemAdmin(user)) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

function SuperAdminRoute({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isSuperAdmin, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-bg)]">
        <Spinner size={24} />
      </div>
    );
  }

  if (!isSuperAdmin) {
    return <Navigate to="/owner/login" replace />;
  }

  return children;
}

function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AppLayout>{children}</AppLayout>;
}

export function AppRouter() {
  const navigate = useNavigate();

  const {
    company,
    selectCompany,
  } = useAuth();

  return (
    <Routes>

      {/* ========================= */}
      {/* AUTHENTICATION             */}
      {/* ========================= */}

      <Route
        path="/company"
        element={
          <AuthLayout>
            <CompanySelectPage
              onSelect={(selectedCompany) => {
                selectCompany(selectedCompany);
                navigate("/login");
              }}
            />
          </AuthLayout>
        }
      />

      <Route
        path="/login"
        element={
          company ? (
            <AuthLayout>
              <LoginPage
                onBack={() => navigate("/company")}
                onSuccess={() => navigate("/dashboard")}
              />
            </AuthLayout>
          ) : (
            <Navigate to="/company" replace />
          )
        }
      />

      <Route
        path="/reset-password"
        element={
          <AuthLayout>
            <ResetPasswordPage />
          </AuthLayout>
        }
      />

      {/* ========================= */}
      {/* SYSTEM OWNER (SUPER ADMIN)*/}
      {/* ========================= */}

      <Route
        path="/owner/login"
        element={
          <AuthLayout>
            <OwnerLoginPage />
          </AuthLayout>
        }
      />

      <Route
        path="/owner"
        element={
          <SuperAdminRoute>
            <OwnerConsolePage />
          </SuperAdminRoute>
        }
      />

      {/* ========================= */}
      {/* PROTECTED APPLICATION      */}
      {/* ========================= */}

      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <AuthenticatedLayout>
              <DashboardPage />
            </AuthenticatedLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/employees"
        element={
          <ProtectedRoute>
            <AuthenticatedLayout>
              <EmployeesPage />
            </AuthenticatedLayout>
          </ProtectedRoute>
        }
      />
 
      <Route
        path="/terminations"
        element={
          <ProtectedRoute>
            <AuthenticatedLayout>
              <EmployeeTerminationPage />
            </AuthenticatedLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/payroll"
        element={
          <ProtectedRoute>
            <AuthenticatedLayout>
              <PayrollPage key="register" initialTab="register" />
            </AuthenticatedLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/payroll/register"
        element={
          <ProtectedRoute>
            <AuthenticatedLayout>
              <PayrollPage key="register" initialTab="register" />
            </AuthenticatedLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/payroll/payslips"
        element={
          <ProtectedRoute>
            <AuthenticatedLayout>
              <PayrollPage key="payslips" initialTab="payslips" />
            </AuthenticatedLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/payroll/history"
        element={
          <ProtectedRoute>
            <AuthenticatedLayout>
              <PayrollPage key="history" initialTab="history" />
            </AuthenticatedLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/payroll/registration"
        element={
          <ProtectedRoute>
            <AuthenticatedLayout>
              <PayrollRegistrationPage />
            </AuthenticatedLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/payroll/input"
        element={
          <ProtectedRoute>
            <AuthenticatedLayout>
              <PayrollInputPage />
            </AuthenticatedLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/payroll/period"
        element={
          <ProtectedRoute>
            <AuthenticatedLayout>
              <PayrollPeriodPage />
            </AuthenticatedLayout>
          </ProtectedRoute>
        }
      />
      
      <Route
        path="/attendance"
        element={
          <ProtectedRoute>
            <AuthenticatedLayout>
              <AttendancePage />
            </AuthenticatedLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/advances"
        element={
          <ProtectedRoute>
            <AuthenticatedLayout>
              <AdvancesPage />
            </AuthenticatedLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/loans"
        element={
          <ProtectedRoute>
            <AuthenticatedLayout>
              <LoansPage />
            </AuthenticatedLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/settings/payroll/advance-types"
        element={
          <AdminRoute>
            <AuthenticatedLayout>
              <AdvanceTypesPage />
            </AuthenticatedLayout>
          </AdminRoute>
        }
      />

      <Route
        path="/settings/company/employment-types"
        element={
          <AdminRoute>
            <AuthenticatedLayout>
              <EmploymentTypesPage />
            </AuthenticatedLayout>
          </AdminRoute>
        }
      />

      <Route
        path="/settings/payroll/leave-types"
        element={
          <AdminRoute>
            <AuthenticatedLayout>
              <LeaveTypesPage />
            </AuthenticatedLayout>
          </AdminRoute>
        }
      />

      <Route
        path="/settings/payroll/loan-types"
        element={
          <AdminRoute>
            <AuthenticatedLayout>
              <LoanTypesPage />
            </AuthenticatedLayout>
          </AdminRoute>
        }
      />

      <Route
        path="/settings/banking/banks"
        element={
          <AdminRoute>
            <AuthenticatedLayout>
              <BanksPage />
            </AuthenticatedLayout>
          </AdminRoute>
        }
      />

      <Route
        path="/departments"
        element={
          <AdminRoute>
            <AuthenticatedLayout>
              <DepartmentsPage />
            </AuthenticatedLayout>
          </AdminRoute>
        }
      />

      <Route
        path="/reports"
        element={
          <ProtectedRoute>
            <AuthenticatedLayout>
              <ReportsPage />
            </AuthenticatedLayout>
          </ProtectedRoute>
        }
      />

      <Route
        path="/settings"
        element={
          <ProtectedRoute>
            <AuthenticatedLayout>
              <SettingsPage />
            </AuthenticatedLayout>
          </ProtectedRoute>
        }
      />

      {/* ========================= */}
      {/* FALLBACK                   */}
      {/* ========================= */}

      <Route
        path="*"
        element={<Navigate to="/dashboard" replace />}
      />

    </Routes>
  );
}