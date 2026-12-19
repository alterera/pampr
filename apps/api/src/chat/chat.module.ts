import { Module } from '@nestjs/common';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module.js';
import { ChatMediaService } from './chat-media.service.js';
import { ChatController } from './chat.controller.js';
import { FirstMessageService } from './first-message.service.js';
import { ChatService } from './chat.service.js';
import { MemoryService } from './memory.service.js';
import { ReplyService } from './reply.service.js';
import { TestChatController } from './test-chat.controller.js';

@Module({
  imports: [SubscriptionsModule],
  controllers: [ChatController, TestChatController],
  providers: [ChatService, ReplyService, MemoryService, ChatMediaService, FirstMessageService],
})
export class ChatModule {}
