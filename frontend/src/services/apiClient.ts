import axios from 'axios';
import { env } from '@/utils/env';

export const apiClient = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: 8000,
  headers: {
    'Content-Type': 'application/json',
  },
});
