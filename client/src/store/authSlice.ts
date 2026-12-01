import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { AuthResponse, User } from "../types";

const STORAGE_KEY = "medistock.auth";

interface AuthState {
  token: string | null;
  user: User | null;
}

function load(): AuthState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as AuthState;
  } catch {
    // Storage blocked or corrupted: start logged out.
  }
  return { token: null, user: null };
}

function save(state: AuthState) {
  try {
    if (state.token) localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Not fatal: the session just won't survive a reload.
  }
}

const authSlice = createSlice({
  name: "auth",
  initialState: load(),
  reducers: {
    loggedIn(state, action: PayloadAction<AuthResponse>) {
      state.token = action.payload.token;
      state.user = action.payload.user;
      save(state);
    },
    loggedOut(state) {
      state.token = null;
      state.user = null;
      save(state);
    },
  },
});

export const { loggedIn, loggedOut } = authSlice.actions;
export default authSlice.reducer;
