import { Body, Controller, Get, Patch, Query } from '@nestjs/common';
import { z } from 'zod';
import { Roles } from '../auth/decorators.js';
import { parseInput } from '../common/validation.js';
import { CostsService } from './costs.service.js';

const daysSchema = z.coerce.number().int().min(1).max(90).default(30);
const settingsSchema = z
  .object({
    freeDailyBudgetInr: z.number().min(0).max(1_000_000),
    liveDailyBudgetInr: z.number().min(0).max(1_000_000),
    messageCostInr: z.number().min(0.001).max(100),
    usdInr: z.number().min(1).max(1000),
    gstPct: z.number().min(0).max(50),
    feePct: z.number().min(0).max(20),
  })
  .partial();

/** Admin: money in, AI cost and profit. None of this is ever sent to users. */
@Roles('ADMIN')
@Controller('admin/costs')
export class CostsController {
  constructor(private readonly costs: CostsService) {}

  @Get()
  report(@Query('days') days?: string) {
    return this.costs.report(parseInput(daysSchema, days));
  }

  @Patch('settings')
  update(@Body() body: unknown) {
    return this.costs.update(parseInput(settingsSchema, body));
  }
}
