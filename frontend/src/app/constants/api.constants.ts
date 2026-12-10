import { environment } from '@env/environment';

export const API_BASE_URL = `${environment.apiUrl}/api`;

export const CLIENT_SOCKET_EVENTS = {
  CONNECT: 'connect',
  DISCONNECT: 'disconnect',
  CONNECT_ERROR: 'connect_error',
  ERROR: 'error',
} as const;
