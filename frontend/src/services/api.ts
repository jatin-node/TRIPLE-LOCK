
import axios from "axios";

const api = axios.create({
  // Production serves the API under the same HTTPS origin through a reverse
  // proxy; localhost is used only by the development setup.
  baseURL: import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? "http://localhost:5000/api" : "/api"),
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 10000,
});

export default api;
