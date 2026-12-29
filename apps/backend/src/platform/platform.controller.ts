import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { UpdateFeeDto } from './dto/platform.dto';
import { PlatformSettingsService } from './platform-settings.service';
import { ProfitService } from './profit.service';

@ApiTags('admin-platform')
@ApiBearerAuth()
@Controller('admin/platform')
export class PlatformController {
  constructor(
    private readonly settings: PlatformSettingsService,
    private readonly profit: ProfitService,
  ) {}

  /** Penyelenggara perlu tahu biaya yang ditambahkan ke harga tiketnya. */
  @Roles(Role.ADMIN, Role.ORGANIZER)
  @Get('fee')
  async fee() {
    return { feePerTicket: await this.settings.getFeePerTicket() };
  }

  @Roles(Role.ADMIN)
  @Patch('fee')
  async updateFee(@Body() dto: UpdateFeeDto) {
    return { feePerTicket: await this.settings.setFeePerTicket(dto.feePerTicket) };
  }

  @Roles(Role.ADMIN)
  @Get('profit')
  dashboard() {
    return this.profit.dashboard();
  }
}
