import { Module } from '@nestjs/common';
import { WalletModule } from '../wallet/wallet.module.js';
import { ChatController } from './chat.controller.js';
import { ChatService } from './chat.service.js';

@Module({
  imports: [WalletModule],
  controllers: [ChatController],
  providers: [ChatService],
})
export class ChatModule {}
