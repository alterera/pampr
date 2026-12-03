import { Module } from '@nestjs/common';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { ChatMediaService } from './chat-media.service.js';
import { ChatController } from './chat.controller.js';
import { ChatService } from './chat.service.js';

@Module({
  imports: [WalletModule, SubscriptionsModule],
  controllers: [ChatController],
  providers: [ChatService, ChatMediaService],
})
export class ChatModule {}
