import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { AuthContext } from "./authContext";
import { supabase } from "../lib/supabase";
import { fetchUserApprovalTasks } from "../services/approvingManagers";
import {
  fetchCompanySubscriptionAccess,
  fetchSuperAdminProfile,
  fetchUserProfile,
  signInWithEmail,
  signOut,
} from "../services/auth";
import type { Company, LoginResult, SuperAdminUser, User } from "../types/authTypes";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [superAdmin, setSuperAdmin] = useState<SuperAdminUser | null>(null);
  const [loading, setLoading] = useState(true);

  const loginInProgress = useRef(false);

  useEffect(() => {
    let active = true;

    async function hydrateSessionUser(userId: string) {
      const [ownerResult, profileResult] = await Promise.allSettled([
        fetchSuperAdminProfile(userId),
        fetchUserProfile(userId),
      ]);

      const activeOwner =
        ownerResult.status === "fulfilled" && ownerResult.value?.active
          ? ownerResult.value
          : null;

      const activeProfile =
        profileResult.status === "fulfilled" &&
        profileResult.value &&
        profileResult.value.user.status === "Active"
          ? profileResult.value
          : null;

      return { activeOwner, activeProfile };
    }

    async function restoreSession() {
      try {
        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession();

        if (sessionError) {
          await supabase.auth.signOut({ scope: "local" }).catch(() => {});
          if (active) {
            setUser(null);
            setSuperAdmin(null);
          }
          return;
        }

        if (!session?.user) return;

        const { activeOwner, activeProfile } = await hydrateSessionUser(
          session.user.id,
        );
        if (!active) return;

        if (!activeOwner && !activeProfile) {
          await signOut();
          setUser(null);
          setSuperAdmin(null);
          return;
        }

        setSuperAdmin(activeOwner);
        if (activeProfile) {
          setUser(activeProfile.user);
          setCompany(activeProfile.company);
        } else {
          setUser(null);
        }
      } catch {
        if (active) {
          setUser(null);
          setSuperAdmin(null);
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
        setSuperAdmin(null);
        return;
      }

      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        try {
          const { activeOwner, activeProfile } = await hydrateSessionUser(
            session.user.id,
          );
          if (!active) return;

          if (!activeOwner && !activeProfile) {
            await signOut();
            setUser(null);
            setSuperAdmin(null);
            return;
          }

          setSuperAdmin(activeOwner);
          if (activeProfile) {
            setUser(activeProfile.user);
            setCompany(activeProfile.company);
          } else {
            setUser(null);
          }
        } catch {
          if (active) {
            setUser(null);
            setSuperAdmin(null);
          }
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

      const [profileData, ownerData] = await Promise.all([
        fetchUserProfile(authUser.id),
        fetchSuperAdminProfile(authUser.id),
      ]);

      let activeProfile = profileData;

      if (!activeProfile || activeProfile.user.companyId !== company.id) {
        // Attempt controlled multi-company admin / owner workspace switch
        const { error: switchErr } = await supabase.rpc("switch_active_company", {
          p_company_id: company.id,
        });

        if (!switchErr) {
          activeProfile = await fetchUserProfile(authUser.id);
        }
      }

      if (!activeProfile) {
        await signOut();
        return {
          ok: false,
          error: "No user profile is linked to this account. Contact your administrator.",
        };
      }

      if (activeProfile.user.status !== "Active") {
        await signOut();
        return {
          ok: false,
          error: "This account is inactive. Contact your administrator.",
        };
      }

      if (activeProfile.user.companyId !== company.id) {
        await signOut();
        return {
          ok: false,
          error: `This account does not belong to ${company.name}.`,
        };
      }

      const subAccess = await fetchCompanySubscriptionAccess(company.id);
      if (!subAccess.allowed) {
        await signOut();
        return {
          ok: false,
          error: `${company.name}'s yearly license is ${subAccess.status?.toLowerCase() ?? "inactive"}. Contact ME-Computer Software Ltd to renew access.`,
        };
      }

      setSuperAdmin(ownerData?.active ? ownerData : null);
      setUser(activeProfile.user);
      setCompany(activeProfile.company);
      return { ok: true };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Invalid email or password.";
      return { ok: false, error: message };
    } finally {
      loginInProgress.current = false;
    }
  };

  const loginSuperAdmin = async (
    email: string,
    password: string,
  ): Promise<LoginResult> => {
    loginInProgress.current = true;
    try {
      const { user: authUser } = await signInWithEmail(email, password);
      if (!authUser) {
        return { ok: false, error: "Unable to sign in. Please try again." };
      }

      const ownerData = await fetchSuperAdminProfile(authUser.id);
      if (!ownerData || !ownerData.active) {
        await signOut();
        return {
          ok: false,
          error: "This account does not have active System Owner privileges.",
        };
      }

      const profileData = await fetchUserProfile(authUser.id).catch(() => null);
      setSuperAdmin(ownerData);
      if (profileData && profileData.user.status === "Active") {
        setUser(profileData.user);
        setCompany(profileData.company);
      } else {
        setUser(null);
        setCompany(null);
      }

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
    setSuperAdmin(null);
  };

  const selectCompany = (selectedCompany: Company) => {
    setCompany(selectedCompany);
  };

  const switchCompanyWorkspace = useCallback(
    async (companyId: string): Promise<boolean> => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.user) return false;

      const { error } = await supabase.rpc("switch_active_company", {
        p_company_id: companyId,
      });
      if (error) return false;

      const refreshed = await fetchUserProfile(session.user.id);
      if (!refreshed) return false;
      setUser(refreshed.user);
      setCompany(refreshed.company);
      return true;
    },
    [],
  );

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
        superAdmin,
        isAuthenticated: !!user,
        isSuperAdmin: Boolean(superAdmin?.active),
        loading,
        login,
        loginSuperAdmin,
        switchCompanyWorkspace,
        logout,
        selectCompany,
        refreshApprovalTasks,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
