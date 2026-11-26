
import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "https://dtp-project.onrender.com/api",
  timeout: 60000,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
});

// Get authentication token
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

// Handle API responses
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.code === "ECONNABORTED") {
      console.error("Request timed out. Please try again.");
    } else if (!error.response) {
      console.error("Unable to connect to the server.");
    }

    return Promise.reject(error);
  }
);

// Convert API errors into readable messages
export const getApiErrorMessage = (error) => {
  if (error.code === "ECONNABORTED") {
    return "Server is taking too long to respond. Please try again.";
  }

  if (!error.response) {
    return "Unable to connect to the server. Please check your internet connection.";
  }

  const data = error.response.data;

  return (
    data?.message ||
    data?.error ||
    "Something went wrong. Please try again."
  );
};

export default api;
export const getApiErrorMessage = (error) => {
  if (error?.code === "ECONNABORTED") {
    return "Server timeout. Please try again.";
  }

  if (!error?.response) {
    return "Unable to connect to the server.";
  }

  return (
    error.response.data?.message ||
    error.response.data?.error ||
    "Something went wrong."
  );
};