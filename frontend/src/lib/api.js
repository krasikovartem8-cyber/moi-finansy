import axios from 'axios';

// Если .env не задан — используем localhost (чтобы не было "undefined/api" и Network Error)
const API_BASE = (process.env.REACT_APP_BACKEND_URL || 'http://localhost:8000') + '/api';

// Create axios instance with optimized settings
const api = axios.create({
  baseURL: API_BASE,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000,  // 30 секунд таймаут
  // Кэширование для GET запросов (браузер сам управляет)
});

// Add auth token to requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle auth errors
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Auth API
export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
};

// User API
export const userAPI = {
  getProfile: () => api.get('/user/profile'),
  updateProfile: (data) => api.put('/user/profile', data),
  upgradeToPremium: () => api.post('/user/upgrade-premium'),
  upgradePlan: (plan) => api.post('/user/upgrade-plan', { plan }),
  getBalance: () => api.get('/user/balance'),
};

// Categories API
export const categoriesAPI = {
  getAll: () => api.get('/categories'),
  create: (data) => api.post('/categories', data),
};

// Transactions API
export const transactionsAPI = {
  getAll: (params) => api.get('/transactions', { params }),
  create: (data) => api.post('/transactions', data),
  delete: (id) => api.delete(`/transactions/${id}`),
};

// Savings Goals API
export const savingsAPI = {
  getAll: () => api.get('/savings-goals'),
  create: (data) => api.post('/savings-goals', data),
  update: (id, data) => api.put(`/savings-goals/${id}`, data),
  delete: (id) => api.delete(`/savings-goals/${id}`),
  fund: (id, amount) => api.post(`/savings-goals/${id}/fund`, { amount }),
};

// Bank Accounts API
export const banksAPI = {
  getAll: () => api.get('/banks'),
  create: (data) => api.post('/banks', data),
  refresh: (id) => api.post(`/banks/${id}/refresh`),
  connect: (bankName) => api.get(`/banks/oauth/${bankName}/authorize`),
};

// AI Assistant API
export const aiAPI = {
  sendMessage: (message, context) => api.post('/ai-assistant', { message, context }),
  getHistory: (limit) => api.get('/ai-assistant/history', { params: { limit } }),
};

// Receipts API (ответ за 1–3 сек — распознавание в фоне на бэкенде)
// options: { is_pdf?: boolean } — если true, бэкенд конвертирует PDF в изображение
export const receiptsAPI = {
  upload: (imageBase64, filename, options = {}) =>
    api.post('/receipts', {
      image_base64: imageBase64,
      filename: filename ?? 'receipt',
      is_pdf: options.is_pdf === true,
    }, { timeout: 15000 }),
  getAll: (limit) => api.get('/receipts', { params: { limit } }),
  delete: (id) => api.delete(`/receipts/${id}`),
};

// Notifications API
export const notificationsAPI = {
  getAll: () => api.get('/notifications'),
  markRead: (id) => api.put(`/notifications/${id}/read`),
  markAllRead: () => api.put('/notifications/read-all'),
  getVapidPublic: () => api.get('/notifications/vapid-public'),
  pushSubscribe: (subscription) => api.post('/notifications/push-subscribe', subscription),
};

// Analytics API
export const analyticsAPI = {
  get: (period) => api.get('/analytics', { params: { period } }),
};

// Payments API (ЮKassa)
export const paymentsAPI = {
  createPayment: (planId, successUrl, cancelUrl) =>
    api.post('/payments/create', { plan_id: planId, success_url: successUrl, cancel_url: cancelUrl }),
  confirmReturn: (plan) => api.get('/payments/confirm-return', { params: { plan } }),
};

export default api;
