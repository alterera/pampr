import { Controller, Get, HttpCode, Module, Post } from '@nestjs/common';
import { CurrentUser, type AuthUser } from '../auth/decorators.js';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module.js';
import { NotificationsService } from './notifications.service.js';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.notifications.list(user);
  }

  /** They looked, so the number on the profile icon goes away. */
  @Post('seen')
  @HttpCode(200)
  seen(@CurrentUser() user: AuthUser) {
    return this.notifications.markSeen(user.id);
  }
}

/** Apart from the rest of the products, because GET /me needs the number of new ones. */
@Module({ imports: [SubscriptionsModule], controllers: [NotificationsController], providers: [NotificationsService], exports: [NotificationsService] })
export class NotificationsModule {}
