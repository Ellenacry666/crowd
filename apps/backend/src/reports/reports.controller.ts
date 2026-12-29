import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { MANAGER_ROLES, OwnershipService } from '../common/ownership/ownership.service';
import { AuthenticatedUser } from '../common/types/authenticated-user';
import { ReportQueryDto } from './dto/report-query.dto';
import { ReportsService } from './reports.service';

@ApiTags('admin-reports')
@ApiBearerAuth()
@Roles(...MANAGER_ROLES)
@Controller('admin/reports')
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly ownership: OwnershipService,
  ) {}

  @Get('summary')
  summary(@CurrentUser() user: AuthenticatedUser) {
    return this.reports.summary(this.ownership.eventScope(user));
  }

  @Get('sales')
  async sales(@Query() q: ReportQueryDto, @CurrentUser() user: AuthenticatedUser) {
    if (q.eventId) await this.ownership.assertEvent(user, q.eventId);
    return this.reports.sales(q.eventId, this.ownership.eventScope(user));
  }

  /** Statistik tiket check-in per acara. Tidak bergantung pada kamera/crowd monitoring. */
  @Get('events/:eventId/checkin-stats')
  async eventCheckInStats(@Param('eventId', ParseUUIDPipe) eventId: string, @CurrentUser() user: AuthenticatedUser) {
    await this.ownership.assertEvent(user, eventId);
    return this.reports.eventCheckInStats(eventId);
  }

  @Get('checkins')
  async checkins(@Query() q: ReportQueryDto, @CurrentUser() user: AuthenticatedUser) {
    if (q.eventId) await this.ownership.assertEvent(user, q.eventId);
    return this.reports.checkins(q.eventId, this.ownership.eventScope(user));
  }
}
