import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiFetch, getToken, setToken } from '../api';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [branches, setBranches] = useState([]);
  const [selectedBranchId, setSelectedBranchId] = useState(() => {
    const saved = localStorage.getItem('tlu_branch_id');
    return saved ? Number(saved) : null;
  });
  const [toast, setToast] = useState(null);
  const [trailerUrl, setTrailerUrl] = useState(null);
  const [showtimeMovie, setShowtimeMovie] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type, id: Date.now() });
    setTimeout(() => {
      setToast((prev) => (prev && Date.now() - prev.id >= 3400 ? null : prev));
    }, 3500);
  }, []);

  const loadBranches = useCallback(async () => {
    try {
      const list = await apiFetch('/api/branches');
      setBranches(list);
      if (list.length > 0) {
        setSelectedBranchId((prev) => {
          const exists = list.some((b) => b.id === prev);
          const next = exists ? prev : list[0].id;
          localStorage.setItem('tlu_branch_id', String(next));
          return next;
        });
      }
    } catch (err) {
      console.error('Failed to load branches:', err);
    }
  }, []);

  const loadMe = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setAuthLoading(false);
      return;
    }
    try {
      const data = await apiFetch('/api/auth/me');
      setUser(data.user);
    } catch {
      setToken('');
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBranches();
    loadMe();
  }, [loadBranches, loadMe]);

  const selectBranch = (id) => {
    const num = Number(id);
    setSelectedBranchId(num);
    localStorage.setItem('tlu_branch_id', String(num));
  };

  const login = (token, userObj) => {
    setToken(token);
    setUser(userObj);
  };

  const logout = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setToken('');
    setUser(null);
    showToast('Đã đăng xuất thành công.', 'info');
  };

  const selectedBranch = branches.find((b) => b.id === selectedBranchId) || branches[0] || null;

  return (
    <AppContext.Provider
      value={{
        user,
        setUser,
        authLoading,
        login,
        logout,
        branches,
        loadBranches,
        selectedBranchId,
        selectedBranch,
        selectBranch,
        toast,
        showToast,
        setToast,
        trailerUrl,
        setTrailerUrl,
        showtimeMovie,
        setShowtimeMovie,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
