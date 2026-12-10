import { api } from "./client";

// FRONTEND_SHARED.md §5.0 — ผิด → 401 "Invalid username or password."
export const login = (username, password) =>
  api("/auth/login", { method: "POST", body: { username, password } });

export const getMe = () => api("/auth/me");
