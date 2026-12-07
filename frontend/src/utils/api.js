import axios from 'axios';

import {API_BASE_URL} from './apiConfig.js';
import {getToken,clearAuth} from './sessionStorage.js';
import {apiEvent,httpOutcome} from './telemetryRules.js';
import {reportEvent} from './telemetry.js';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = getToken();
  const event=apiEvent(config.method,config.url);
  if(event)config.experienceMetric={event,started:performance.now()};
  if (token && token !== 'undefined' && token !== 'null') {
    config.headers.Authorization = `Bearer ${token}`;
  }

  // Axios inherits the instance-wide JSON content type. That header breaks
  // browser FormData uploads because the multipart boundary is not added.
  // Remove it for FormData so the browser can set multipart/form-data correctly.
  if (typeof FormData !== 'undefined' && config.data instanceof FormData) {
    if (typeof config.headers.delete === 'function') {
      config.headers.delete('Content-Type');
    } else {
      delete config.headers['Content-Type'];
      delete config.headers['content-type'];
    }
  }

  return config;
});

api.interceptors.response.use(
  (response) => {
    const metric=response.config?.experienceMetric;
    if(metric)reportEvent(metric.event,httpOutcome(response.status),performance.now()-metric.started);
    return response;
  },
  (error) => {
    const metric=error.config?.experienceMetric;
    if(metric)reportEvent(metric.event,httpOutcome(error.response?.status,error.code),performance.now()-metric.started);
    if (error.response?.status === 401) {
      clearAuth();
      const currentPath = window.location.pathname;
      if (currentPath !== '/login' && currentPath !== '/signup' && currentPath !== '/') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
