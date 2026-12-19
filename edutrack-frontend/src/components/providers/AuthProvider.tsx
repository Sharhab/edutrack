"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { AuthUser } from "../../types/auth";

type AuthContextType = {
  user: AuthUser | null;
  token: string | null;
  hydrated: boolean;
  setSession: (token: string, user: AuthUser) => void;
  logout: () => void;
};

const AuthContext = createContext<AuthContextType | null>(null);

export default function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const savedToken = localStorage.getItem("token");
      const savedUser = localStorage.getItem("user");
      if (savedToken && savedUser) {
        const parsedUser: AuthUser = JSON.parse(savedUser);
        if (!parsedUser?._id) {
          console.warn("Invalid user in storage, clearing session");
          localStorage.removeItem("token");
          localStorage.removeItem("user");
          setHydrated(true);
          return;
        }
        setToken(savedToken);
        setUser(parsedUser);
      }
    } catch (error) {
      console.error("Session restore failed", error);
      localStorage.removeItem("token");
      localStorage.removeItem("user");
    } finally {
      setHydrated(true);
    }
  }, []);

  function setSession(nextToken: string, nextUser: AuthUser) {
    // The signed token is authoritative for the active school. This matters
    // when switching between the original school and a group branch.
    let sessionUser = nextUser;
    try {
      const encodedPayload = nextToken.split(".")[1];
      if (encodedPayload) {
        const normalized = encodedPayload.replace(/-/g, "+").replace(/_/g, "/");
        const payload = JSON.parse(atob(normalized));
        if (payload.schoolId) {
          sessionUser = { ...nextUser, schoolId: String(payload.schoolId) };
        } else {
          const { schoolId: _staleSchoolId, ...userWithoutSchool } = nextUser;
          sessionUser = userWithoutSchool as AuthUser;
        }
      }
    } catch (error) {
      console.error("Could not read active school from session token:", error);
    }

    localStorage.setItem("token", nextToken);
    localStorage.setItem("user", JSON.stringify(sessionUser));

    document.cookie = `token=${encodeURIComponent(nextToken)}; path=/; max-age=86400; SameSite=Lax`;
    document.cookie = `role=${encodeURIComponent(sessionUser.role)}; path=/; max-age=86400; SameSite=Lax`;

    if (sessionUser.schoolId) {
      document.cookie = `schoolId=${encodeURIComponent(sessionUser.schoolId)}; path=/; max-age=86400; SameSite=Lax`;
    } else {
      document.cookie = "schoolId=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";
    }

    setToken(nextToken);
    setUser(sessionUser);
  }

  function logout() {
    try {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      document.cookie = "token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";
      document.cookie = "role=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";
      document.cookie = "schoolId=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT";
    } catch (error) {
      console.error(error);
    }
    setToken(null);
    setUser(null);
    window.location.href = "/login";
  }

  return (
    <AuthContext.Provider value={{ user, token, hydrated, setSession, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
