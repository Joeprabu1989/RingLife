import axios from "axios";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
export const API = `${BACKEND_URL}/api`;

export const api = axios.create({
  baseURL: API,
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("ringlife_token");
  config.headers = config.headers || {};
  // Do NOT overwrite an Authorization header the caller already set
  // (the /admin console passes its own admin token per-request).
  if (token && !config.headers.Authorization && !config.headers.authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (r) => r,
  (err) => {
    // Normalize FastAPI validation errors (detail as array) into a string so
    // callers can safely render `e.response.data.detail` in a toast.
    const d = err?.response?.data;
    if (d && typeof d === "object") {
      if (Array.isArray(d.detail)) {
        d.detail = d.detail
          .map((x) => (typeof x === "string" ? x : x?.msg || JSON.stringify(x)))
          .join("; ");
      } else if (d.detail && typeof d.detail !== "string") {
        d.detail = JSON.stringify(d.detail);
      }
    }
    if (err?.response?.status === 401) {
      localStorage.removeItem("ringlife_token");
    }
    return Promise.reject(err);
  }
);
