import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";
import {
  getToken,
  setToken,
  getRefreshToken,
  setRefreshToken,
  clearAuthStorage,
} from "../utils/token";
import { extractErrorCode, localizeApiMessage } from "../utils/localizedMessages";

const baseURL = import.meta.env.VITE_API_BASE_URL || "/api";

const axiosClient = axios.create({
  baseURL,
  headers: {
    "Content-Type": "application/json",
  },
});

// Request interceptor: attach Bearer JWT token if present
axiosClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = getToken();
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error: AxiosError) => {
    return Promise.reject(error);
  }
);

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (error: unknown) => void;
}> = [];

const processQueue = (error: unknown, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else if (token) {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

// Response interceptor: unwrap response data and localize user-facing API messages into Vietnamese
axiosClient.interceptors.response.use(
  (response) => {
    const payload = response.data;
    if (payload && typeof payload === "object" && typeof (payload as { message?: unknown }).message === "string") {
      const code = extractErrorCode(payload);
      const isFailure = (payload as { success?: unknown }).success === false;
      const localized = localizeApiMessage((payload as { message: string }).message, {
        code,
        status: isFailure ? (response.status >= 400 ? response.status : 400) : response.status,
      });
      if (localized) {
        return { ...payload, message: localized };
      }
    }
    return payload;
  },
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };

    // Auto token refresh on 401 Unauthorized (except for login & refresh-token endpoints)
    if (
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !originalRequest.url?.includes("/auth/login") &&
      !originalRequest.url?.includes("/auth/refresh-token")
    ) {
      const storedRefreshToken = getRefreshToken();

      if (storedRefreshToken) {
        if (isRefreshing) {
          return new Promise((resolve, reject) => {
            failedQueue.push({ resolve, reject });
          })
            .then((newToken) => {
              if (originalRequest.headers) {
                originalRequest.headers.Authorization = `Bearer ${newToken}`;
              }
              return axiosClient(originalRequest);
            })
            .catch((err) => Promise.reject(err));
        }

        originalRequest._retry = true;
        isRefreshing = true;

        try {
          const refreshRes = await axios.post(
            `${baseURL}/auth/refresh-token`,
            { refreshToken: storedRefreshToken },
            { headers: { "Content-Type": "application/json" } }
          );

          if (refreshRes.data?.success && refreshRes.data?.data?.accessToken) {
            const newAccessToken = refreshRes.data.data.accessToken;
            const newRefreshToken = refreshRes.data.data.refreshToken;

            setToken(newAccessToken);
            if (newRefreshToken) {
              setRefreshToken(newRefreshToken);
            }

            processQueue(null, newAccessToken);

            if (originalRequest.headers) {
              originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
            }
            return axiosClient(originalRequest);
          } else {
            processQueue(new Error("Refresh token invalid"));
            clearAuthStorage();
            if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
              window.location.href = "/login";
            }
          }
        } catch (refreshErr) {
          processQueue(refreshErr, null);
          clearAuthStorage();
          if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
            window.location.href = "/login";
          }
          return Promise.reject(refreshErr);
        } finally {
          isRefreshing = false;
        }
      } else {
        clearAuthStorage();
        if (typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
          window.location.href = "/login";
        }
      }
    }

    if (error.response) {
      const status = error.response.status;
      const data = error.response.data;

      if (data && typeof data === "object") {
        const code = extractErrorCode(data);
        const rawMsg = typeof (data as { message?: unknown }).message === "string"
          ? (data as { message: string }).message
          : error.message;
        const localizedMessage = localizeApiMessage(rawMsg, { code, status });
        return Promise.reject({
          ...data,
          message: localizedMessage,
          status: (data as { status?: number }).status ?? status,
          statusCode: (data as { statusCode?: number }).statusCode ?? status,
        });
      }

      const rawText = typeof data === "string" && data.trim() ? data : error.message;
      return Promise.reject({
        success: false,
        status,
        statusCode: status,
        message: localizeApiMessage(rawText, { status }),
        data,
      });
    }

    // Timeout error
    if (error.code === "ECONNABORTED" || /timeout/i.test(error.message || "")) {
      return Promise.reject({
        success: false,
        status: 0,
        statusCode: 0,
        isTimeout: true,
        message: localizeApiMessage(error.message, { isTimeout: true }),
      });
    }

    // Friendly message when server is down or unreachable
    if (error.message === "Network Error" || error.code === "ERR_NETWORK" || !error.response) {
      return Promise.reject({
        success: false,
        status: 0,
        statusCode: 0,
        isNetworkError: true,
        message: localizeApiMessage(error.message, { isNetworkError: true }),
      });
    }

    return Promise.reject({
      success: false,
      status: 0,
      statusCode: 0,
      message: error.message || "Đã xảy ra lỗi khi kết nối máy chủ.",
    });
  }
);

export default axiosClient;


