import { createContext, useContext, useEffect, useState } from "react";
import { apiRequest } from "./api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("skillpath_token");
    if (!token) {
      setLoading(false);
      return;
    }
    apiRequest("/auth/me")
      .then((res) => setUser(res.user))
      .catch(() => {
        localStorage.removeItem("skillpath_token");
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  function loginSuccess(data) {
    localStorage.setItem("skillpath_token", data.token);
    setUser(data.user);
  }

  function logout() {
    localStorage.removeItem("skillpath_token");
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, loading, loginSuccess, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
