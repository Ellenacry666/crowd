import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { MANAGER_ROLES, OwnershipService } from '../common/ownership/ownership.service';
import { AuthenticatedUser } from '../common/types/authenticated-user';
import { CreateLineupDto, UpdateLineupDto } from './dto/lineup.dto';
import { LineupsService } from './lineups.service';

@ApiTags('admin-lineups')
@ApiBearerAuth()
@Roles(...MANAGER_ROLES)
@Controller('admin')
export class AdminLineupsController {
  constructor(
    private readonly lineups: LineupsService,
    private readonly ownership: OwnershipService,
  ) {}

  @Get('events/:eventId/lineups')
  async list(@Param('eventId', ParseUUIDPipe) eventId: string, @CurrentUser() user: AuthenticatedUser) {
    await this.ownership.assertEvent(user, eventId);
    return this.lineups.list(eventId);
  }

  @Post('events/:eventId/lineups')
  async create(
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Body() dto: CreateLineupDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    await this.ownership.assertEvent(user, eventId);
    return this.lineups.create(eventId, dto);
  }

  @Patch('lineups/:id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLineupDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    await this.ownership.assertLineup(user, id);
    return this.lineups.update(id, dto);
  }

  @Delete('lineups/:id')
  @HttpCode(200)
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    await this.ownership.assertLineup(user, id);
    return this.lineups.remove(id);
  }
}
