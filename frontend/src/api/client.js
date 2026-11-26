
import axios from "axios";

const api = axios.create({
  baseURL: "https://dtp-project.onrender.com/api",
  timeout: 60000,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
});

// Request interceptor
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.code === "ECONNABORTED") {
      console.error("Request timed out. Backend may be waking up.");
    } else if (!error.response) {
      console.error("Unable to connect to backend.");
    } else {
      console.error("API Error:", error.response.data);
    }

    return Promise.reject(error);
  }
);

export default api;
