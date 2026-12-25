// Khaali = same origin (local me Vite proxy, production me same server)
const BACKEND_URL = import.meta.env.VITE_API_URL || "";

export function apiUrl(path) {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${BACKEND_URL}${normalizedPath}`;
}
