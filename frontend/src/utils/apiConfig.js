const fallback='https://haveresume-com-878344.hostingersite.com';
const configured=(import.meta.env.VITE_API_URL||fallback).replace(/\/+$/,'');
export const API_BASE_URL=configured.endsWith('/api')?configured:configured+'/api';
