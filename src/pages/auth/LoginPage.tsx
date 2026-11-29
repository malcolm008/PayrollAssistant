import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  LogIn,
  Mail,
  ShieldAlert,
  ShieldLock,
} from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { useAuth } from "../../hooks/useAuth";
import { requestPasswordReset } from "../../services/auth";

interface LoginPageProps {
  onBack: () => void;
  onSuccess: () => void;
}

export function LoginPage({
  onBack,
  onSuccess,
}: LoginPageProps) {
  const { company, login } = useAuth();

  const [mode, setMode] = useState<"login" | "forgot">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [resetSent, setResetSent] = useState(false);

  const switchMode = (nextMode: "login" | "forgot") => {
    setMode(nextMode);
    setError("");
    setResetSent(false);
  };

  const handleLoginSubmit = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    setError("");

    if (!email.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }

    setLoading(true);

    try {
      const result = await login(email, password);

      if (!result.ok) {
        setError(
          result.error ??
            "Unable to sign in. Please check your credentials.",
        );
      } else {
        onSuccess();
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleResetRequest = async (
    event: React.FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();

    setError("");
    setResetSent(false);

    if (!email.trim()) {
      setError("Please enter your account email address.");
      return;
    }

    setLoading(true);

    try {
      await requestPasswordReset(email);
      setResetSent(true);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to send reset email. Please try again.";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md">
      <button
        onClick={mode === "forgot" ? () => switchMode("login") : onBack}
        className="mb-6 flex items-center gap-2 text-xs text-[var(--color-text-muted)] transition-colors hover:text-[var(--color-text)]"
      >
        <ArrowLeft size={14} />
        {mode === "forgot" ? "Back to sign in" : "Change company"}
      </button>

      <Card className="overflow-hidden">
        <div className="border-b border-[var(--color-border)] px-6 py-7">
          <div className="flex items-center gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--color-brand-soft)] text-[var(--color-brand)]">
              <ShieldLock size={21} />
            </div>

            <div className="flex flex-col justify-center">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--color-brand)]">
                {company?.name}
              </p>

              <h1 className="mt-0.5 text-xl font-semibold text-[var(--color-text)]">
                {mode === "forgot" ? "Reset password" : "Payroll Assistant"}
              </h1>
            </div>
          </div>
        </div>

        {mode === "login" ? (
          <form className="space-y-5 p-6" onSubmit={handleLoginSubmit}>
            {error && (
              <div className="flex gap-3 rounded-lg border border-[var(--color-danger)]/20 bg-[var(--color-danger)]/[0.05] p-3">
                <ShieldAlert
                  size={17}
                  className="mt-0.5 shrink-0 text-[var(--color-danger)]"
                />

                <p className="text-xs leading-5 text-[var(--color-danger)]">
                  {error}
                </p>
              </div>
            )}

            <Input
              id="email"
              label="Email"
              type="email"
              placeholder="name@company.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
            />

            <div className="relative">
              <Input
                id="password"
                label="Password"
                type={showPassword ? "text" : "password"}
                placeholder=""
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="current-password"
                className="pr-11"
              />

              <button
                type="button"
                onClick={() => setShowPassword((value) => !value)}
                className="absolute right-3 top-[30px] flex h-8 w-8 items-center justify-center rounded-md text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => switchMode("forgot")}
                className="text-xs text-[var(--color-brand)] hover:text-[var(--color-brand-hover)]"
              >
                Forgot password?
              </button>
            </div>

            <Button
              type="submit"
              loading={loading}
              disabled={loading}
              className="w-full"
            >
              {!loading && <LogIn size={16} />}
              Sign In
            </Button>
          </form>
        ) : (
          <form className="space-y-5 p-6" onSubmit={handleResetRequest}>
            <p className="text-xs leading-5 text-[var(--color-text-secondary)]">
              Enter your account email and we will send you a link to set a new
              password.
            </p>

            {error && (
              <div className="flex gap-3 rounded-lg border border-[var(--color-danger)]/20 bg-[var(--color-danger)]/[0.05] p-3">
                <ShieldAlert
                  size={17}
                  className="mt-0.5 shrink-0 text-[var(--color-danger)]"
                />

                <p className="text-xs leading-5 text-[var(--color-danger)]">
                  {error}
                </p>
              </div>
            )}

            {resetSent && (
              <div className="flex gap-3 rounded-lg border border-[var(--color-success)]/25 bg-[var(--color-success)]/[0.06] p-3">
                <CheckCircle2
                  size={17}
                  className="mt-0.5 shrink-0 text-[var(--color-success)]"
                />

                <p className="text-xs leading-5 text-[var(--color-text)]">
                  Reset link sent to <span className="font-semibold">{email}</span>.
                  Check your inbox and follow the link to create a new password.
                </p>
              </div>
            )}

            <Input
              id="reset-email"
              label="Email"
              type="email"
              placeholder="name@company.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
            />

            <Button
              type="submit"
              loading={loading}
              disabled={loading}
              className="w-full"
            >
              {!loading && <Mail size={16} />}
              Send Reset Link
            </Button>
          </form>
        )}

        <div className="border-t border-[var(--color-border)] px-6 py-4 text-[10px] text-[var(--color-text-disabled)]">
          Access is restricted to authorized personnel.
        </div>
      </Card>
    </div>
  );
}