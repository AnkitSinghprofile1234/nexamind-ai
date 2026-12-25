import axios from "axios";

// Khaali = same origin (local me Vite proxy, production me same server)
const BACKEND_URL = import.meta.env.VITE_API_URL || "";

const api = axios.create({
  baseURL: BACKEND_URL,
  headers: { "Content-Type": "application/json" },
  withCredentials: false,
  timeout: 60000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("nexamind_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.clear();
      window.location.href = "/login";
    }
    if (error.code === "ECONNABORTED" || !error.response) {
      error.message = "Server se connect nahi ho paya. Backend chal raha hai ya nahi check karo.";
    }
    return Promise.reject(error);
  }
);

const retryRequest = async (fn, retries = 3, delay = 5000) => {
  for (let i = 0; i < retries; i++) {
    try {
      return await fn();
    } catch (err) {
      if (i === retries - 1) throw err;
      await new Promise((r) => setTimeout(r, delay));
    }
  }
};

export { retryRequest };
export default api;
