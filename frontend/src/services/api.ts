import axios from 'axios';
import { useUiStore } from '../stores/ui.store';
import { getApiBaseUrl } from '../config/api-url';

export const API_BASE_URL = getApiBaseUrl();

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    Pragma: 'no-cache',
    Expires: '0',
  },
});

apiClient.interceptors.request.use((config) => {
  try {
    const token = localStorage.getItem('quizmaster_auth_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    } else {
      delete config.headers.Authorization;
    }
  } catch (err) {
    // Ignore storage parse error
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    // A 401 can also mean a wrong password. Only this code says the session itself
    // is over, so nothing else may sign the user out and discard their work.
    if (error.response?.status === 401 && error.response.data?.error === 'SESSION_INVALID') {
      localStorage.removeItem('quizmaster_auth_token');
      localStorage.removeItem('quizmaster_auth_user');
      try {
        localStorage.removeItem('quiz-master-taking-storage');
      } catch {
        // Ignore
      }
      try {
        useUiStore.getState().clearToasts();
      } catch {
        // Ignore
      }
      // Use location reload/redirect to force clear state
      if (window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);
