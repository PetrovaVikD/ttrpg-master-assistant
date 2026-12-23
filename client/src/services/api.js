import axios from 'axios';
import { apiErrorMessage } from '../utils/apiError.js';

const api = axios.create({
    baseURL: 'http://localhost:3001/api',
});

api.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

api.interceptors.response.use(undefined, error => {
    if (axios.isCancel(error)) return Promise.reject(error);
    const message = apiErrorMessage(error);
    error.message = message;
    if (error.response) {
        const data = error.response.data;
        error.response.data = {
            ...(data && typeof data === 'object' && !Array.isArray(data) ? data : {}),
            error: message
        };
    }
    return Promise.reject(error);
});

export default api;
