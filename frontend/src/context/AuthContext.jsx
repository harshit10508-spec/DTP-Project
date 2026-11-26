
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from "react";

import api from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem("smartfarm_user");

    try {
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem("smartfarm_token");

    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const res = await api.get("/auth/me");

      setUser(res.data.user);

      localStorage.setItem(
        "smartfarm_user",
        JSON.stringify(res.data.user)
      );
    } catch (error) {
      localStorage.removeItem("smartfarm_token");
      localStorage.removeItem("smartfarm_user");
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email, password) => {
    const res = await api.post("/auth/login", {
      email,
      password,
    });

    if (!res.data.token) {
      throw new Error("Authentication token was not received.");
    }

    localStorage.setItem("smartfarm_token", res.data.token);

    if (res.data.user) {
      localStorage.setItem(
        "smartfarm_user",
        JSON.stringify(res.data.user)
      );
      setUser(res.data.user);
    }

    return res.data;
  };

  const register = async (payload) => {
    const res = await api.post("/auth/register", payload);

    if (!res.data.token) {
      throw new Error("Authentication token was not received.");
    }

    localStorage.setItem("smartfarm_token", res.data.token);

    if (res.data.user) {
      localStorage.setItem(
        "smartfarm_user",
        JSON.stringify(res.data.user)
      );
      setUser(res.data.user);
    }

    return res.data;
  };

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // Ignore logout network errors
    }

    localStorage.removeItem("smartfarm_token");
    localStorage.removeItem("smartfarm_user");

    setUser(null);
  };

  const updateUserLocal = (updatedUser) => {
    setUser(updatedUser);

    localStorage.setItem(
      "smartfarm_user",
      JSON.stringify(updatedUser)
    );
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        refreshUser,
        updateUserLocal,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);

  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return ctx;
}
