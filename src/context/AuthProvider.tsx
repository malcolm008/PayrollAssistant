import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AuthContext } from "./authContext";
import { supabase } from "../lib/supabase";
import { fetchUserApprovalTasks } from "../services/approvingManagers";
import {
  fetchUserProfile,
  signInWithEmail,
  signOut,
} from "../services/auth";
import type { Company, LoginResult, User } from "../types/authTypes";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [loading, setLoading] = useState(true);

  // Prevents onAuthStateChange from setting state before login() finishes company checks
  const loginInProgress = useRef(false);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      try {
        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession();

        if (sessionError) {
          await supabase.auth.signOut({ scope: "local" }).catch(() => {});
          if (active) setUser(null);
          return;
        }

        if (!session?.user) return;

        const profileData = await fetchUserProfile(session.user.id);
        if (!active) return;

        if (!profileData || profileData.user.status !== "Active") {
          await signOut();
          return;
        }

        setUser(profileData.user);
        setCompany(profileData.company);
      } catch {
        if (active) {
          setUser(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    restoreSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (loginInProgress.current) return;

      if (event === "SIGNED_OUT" || !session?.user) {
        setUser(null);
        return;
      }

      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        try {
          const profileData = await fetchUserProfile(session.user.id);
          if (!active) return;

          if (!profileData || profileData.user.status !== "Active") {
            await signOut();
            setUser(null);
            return;
          }

          setUser(profileData.user);
          setCompany(profileData.company);
        } catch {
          if (active) setUser(null);
        }
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const login = async (email: string, password: string): Promise<LoginResult> => {
    if (!company) {
      return { ok: false, error: "Please select a company first." };
    }

    loginInProgress.current = true;
    try {
      const { user: authUser } = await signInWithEmail(email, password);
      if (!authUser) {
        return { ok: false, error: "Unable to sign in. Please try again." };
      }

      const profileData = await fetchUserProfile(authUser.id);
      if (!profileData) {
        await signOut();
        return {
          ok: false,
          error: "No user profile is linked to this account. Contact your administrator.",
        };
      }

      if (profileData.user.status !== "Active") {
        await signOut();
        return {
          ok: false,
          error: "This account is inactive. Contact your administrator.",
        };
      }

      if (profileData.user.companyId !== company.id) {
        await signOut();
        return {
          ok: false,
          error: `This account does not belong to ${company.name}.`,
        };
      }

      setUser(profileData.user);
      setCompany(profileData.company);
      return { ok: true };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Invalid email or password.";
      return { ok: false, error: message };
    } finally {
      loginInProgress.current = false;
    }
  };

  const logout = async () => {
    await signOut();
    setUser(null);
    setCompany(null);
  };

  const selectCompany = (selectedCompany: Company) => {
    setCompany(selectedCompany);
  };

  const refreshApprovalTasks = useCallback(async () => {
    if (!user) return;
    const approvingTasks = await fetchUserApprovalTasks(user.id, user.companyId);
    setUser((current) =>
      current && current.id === user.id
        ? { ...current, approvingTasks }
        : current,
    );
  }, [user]);

  return (
    <AuthContext.Provider
      value={{
        user,
        company,
        isAuthenticated: !!user,
        loading,
        login,
        logout,
        selectCompany,
        refreshApprovalTasks,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
