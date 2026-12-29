import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { MANAGER_ROLES, OwnershipService } from '../common/ownership/ownership.service';
import { AuthenticatedUser } from '../common/types/authenticated-user';
import { CamerasService } from './cameras.service';
import { CrowdService } from './crowd.service';
import { CreateCameraDto, DashboardQueryDto, UpdateCameraDto } from './dto/crowd.dto';

@ApiTags('admin-crowd')
@ApiBearerAuth()
@Roles(...MANAGER_ROLES)
@Controller('admin')
export class AdminCrowdController {
  constructor(
    private readonly crowd: CrowdService,
    private readonly cameras: CamerasService,
    private readonly ownership: OwnershipService,
  ) {}

  @Get('events/:eventId/crowd/dashboard')
  async dashboard(
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Query() q: DashboardQueryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    await this.ownership.assertEvent(user, eventId);
    return this.crowd.dashboard(eventId, q.minutes);
  }

  @Get('events/:eventId/cameras')
  async listCameras(@Param('eventId', ParseUUIDPipe) eventId: string, @CurrentUser() user: AuthenticatedUser) {
    await this.ownership.assertEvent(user, eventId);
    return this.cameras.list(eventId);
  }

  @Post('events/:eventId/cameras')
  async createCamera(
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Body() dto: CreateCameraDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    await this.ownership.assertEvent(user, eventId);
    return this.cameras.create(eventId, dto);
  }

  @Patch('cameras/:id')
  async updateCamera(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCameraDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    await this.ownership.assertCamera(user, id);
    return this.cameras.update(id, dto);
  }

  @Post('cameras/:id/rotate-key')
  @HttpCode(200)
  async rotateKey(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    await this.ownership.assertCamera(user, id);
    return this.cameras.rotateKey(id);
  }

  @Delete('cameras/:id')
  @HttpCode(200)
  async removeCamera(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    await this.ownership.assertCamera(user, id);
    return this.cameras.remove(id);
  }
}
