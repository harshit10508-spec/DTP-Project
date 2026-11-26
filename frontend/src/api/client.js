
import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "https://dtp-project.onrender.com/api",
  timeout: 60000,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("smartfarm_token");

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => Promise.reject(error)
);

export const getApiErrorMessage = (error) => {
  if (error?.code === "ECONNABORTED") {
    return "Server is taking too long to respond. Please try again.";
  }

  if (!error?.response) {
    return "Unable to connect to the server. Please check your internet connection.";
  }

  return (
    error.response.data?.message ||
    error.response.data?.error ||
    "Something went wrong. Please try again."
  );
};

export default api;
