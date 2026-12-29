import { Global, Module } from '@nestjs/common';
import { PlatformController } from './platform.controller';
import { PlatformSettingsService } from './platform-settings.service';
import { ProfitService } from './profit.service';

@Global()
@Module({
  controllers: [PlatformController],
  providers: [PlatformSettingsService, ProfitService],
  exports: [PlatformSettingsService],
})
export class PlatformModule {}
