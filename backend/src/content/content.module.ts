import { Module } from '@nestjs/common';
import { MediaController } from '../media/media.controller.js';
import { WalletModule } from '../wallet/wallet.module.js';
import { ContentController } from './content.controller.js';
import { ContentService } from './content.service.js';

@Module({
  imports: [WalletModule],
  controllers: [ContentController, MediaController],
  providers: [ContentService],
  exports: [ContentService],
})
export class ContentModule {}
