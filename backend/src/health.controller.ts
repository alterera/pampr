import { Controller, Get } from '@nestjs/common';
import { Public } from './auth/decorators.js';

@Controller()
export class HealthController {
  /** Friendly root so opening the API in a browser doesn't look broken. */
  @Public()
  @Get()
  root() {
    return { name: 'Pampr API', version: 'v1', status: 'ok' };
  }

  @Public()
  @Get('health')
  health() {
    return { status: 'ok' };
  }
}
