import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { toNodeHandler } from 'better-auth/node';
import type { NextFunction, Request, Response } from 'express';
import { AUTH, AUTH_PATH, type Auth } from './auth/auth.js';
import { allowedOrigins, type Env } from './config/env.js';

/** HTTP setup shared by main.ts and the e2e tests. Call before listen()/init(). */
export function configureApp(app: INestApplication) {
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  app.enableCors({ origin: allowedOrigins(config.get('CORS_ORIGINS', { infer: true })), credentials: true });

  // Better Auth reads the raw request, so it is mounted ahead of Nest's body parser.
  const handler = toNodeHandler(app.get<Auth>(AUTH));
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path.startsWith(`${AUTH_PATH}/`)) void handler(req, res).catch(next);
    else next();
  });
}
