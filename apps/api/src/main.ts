import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true }); // rawBody: Cashfree webhook signatures
  const origins = (process.env.CORS_ORIGINS ?? 'http://localhost:3001').split(',').map((o) => o.trim());
  app.enableCors({ origin: origins, credentials: true });
  app.enableShutdownHooks();
  // In production the container listens on 0.0.0.0 and compose.yml publishes it on 127.0.0.1 only (nginx is in front).
  await app.listen(process.env.PORT ?? 3000, process.env.HOST ?? '0.0.0.0');
}
await bootstrap();
