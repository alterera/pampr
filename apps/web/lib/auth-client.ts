import { createAuthClient } from 'better-auth/react';
import { API_URL } from './api';

/** Better Auth lives in the API. The session is an httpOnly cookie there, so nothing is stored in this app. */
export const authClient = createAuthClient({ baseURL: API_URL });
