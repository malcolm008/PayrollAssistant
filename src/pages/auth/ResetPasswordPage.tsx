import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  ShieldAlert,
  ShieldLock,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { Spinner } from "../../components/ui/Spinner";
import { supabase } from "../../lib/supabase";
import { signOut, updatePassword } from "../../services/auth";

export function ResetPasswordPage() {
  const navigate = useNavigate();

  const [checking, setChecking] = useState(true);
  const [hasSession, setHasSession] = useState(false);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [updated, setUpdated] = useState(false);

  useEffect(() => {
    let active = true;

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      setHasSession(!!session);
      setChecking(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") {
        setHasSession(!!session);
        setChecking(false);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");

    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      await updatePassword(password);
      await signOut();
      setUpdated(true);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Unable to update password. Please request a new reset link.";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md">
      <Card className="overflow-hidden">
        <div className="border-b border-[var(--color-border)] px-6 py-7">
          <div className="flex items-center gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--color-brand-soft)] text-[var(--color-brand)]">
              <ShieldLock size={21} />
            </div>

            <div className="flex flex-col justify-center">
              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--color-brand)]">
                Account Recovery
              </p>

              <h1 className="mt-0.5 text-xl font-semibold text-[var(--color-text)]">
                Set New Password
              </h1>
            </div>
          </div>
        </div>

        <div className="p-6">
          {checking ? (
            <div className="flex items-center justify-center gap-3 py-8 text-sm text-[var(--color-text-muted)]">
              <Spinner size={18} />
              Verifying recovery link...
            </div>
          ) : updated ? (
            <div className="space-y-5">
              <div className="flex gap-3 rounded-lg border border-[var(--color-success)]/25 bg-[var(--color-success)]/[0.06] p-3">
                <CheckCircle2
                  size={17}
                  className="mt-0.5 shrink-0 text-[var(--color-success)]"
                />

                <p className="text-xs leading-5 text-[var(--color-text)]">
                  Your password has been updated. You can now sign in with your
                  new password.
                </p>
              </div>

              <Button
                type="button"
                className="w-full"
                onClick={() => navigate("/company", { replace: true })}
              >
                Continue to Sign In
              </Button>
            </div>
          ) : !hasSession ? (
            <div className="space-y-5">
              <div className="flex gap-3 rounded-lg border border-[var(--color-danger)]/20 bg-[var(--color-danger)]/[0.05] p-3">
                <ShieldAlert
                  size={17}
                  className="mt-0.5 shrink-0 text-[var(--color-danger)]"
                />

                <p className="text-xs leading-5 text-[var(--color-danger)]">
                  This password reset link is invalid or has expired. Please
                  request a new one from the login page.
                </p>
              </div>

              <Button
                type="button"
                variant="secondary"
                className="w-full"
                onClick={() => navigate("/company", { replace: true })}
              >
                Back to Sign In
              </Button>
            </div>
          ) : (
            <form className="space-y-5" onSubmit={handleSubmit}>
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

              <div className="relative">
                <Input
                  id="new-password"
                  label="New Password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="new-password"
                  hint="At least 8 characters"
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

              <Input
                id="confirm-password"
                label="Confirm New Password"
                type={showPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
              />

              <Button
                type="submit"
                loading={loading}
                disabled={loading}
                className="w-full"
              >
                {!loading && <KeyRound size={16} />}
                Update Password
              </Button>
            </form>
          )}
        </div>

        <div className="border-t border-[var(--color-border)] px-6 py-4 text-[10px] text-[var(--color-text-disabled)]">
          Access is restricted to authorized personnel.
        </div>
      </Card>
    </div>
  );
}
