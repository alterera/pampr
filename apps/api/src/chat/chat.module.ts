import { Module } from '@nestjs/common';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module.js';
import { ChatMediaService } from './chat-media.service.js';
import { ChatController } from './chat.controller.js';
import { FirstMessageService } from './first-message.service.js';
import { ChatService } from './chat.service.js';

@Module({
  imports: [SubscriptionsModule],
  controllers: [ChatController],
  providers: [ChatService, ChatMediaService, FirstMessageService],
})
export class ChatModule {}
