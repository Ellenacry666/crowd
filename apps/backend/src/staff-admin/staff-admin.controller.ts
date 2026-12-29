import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { MANAGER_ROLES } from '../common/ownership/ownership.service';
import { AuthenticatedUser } from '../common/types/authenticated-user';
import { AssignStaffDto, CreateStaffDto, UpdateStaffDto } from './dto/staff.dto';
import { StaffAdminService } from './staff-admin.service';

// ADMIN mengelola semua petugas; ORGANIZER hanya petugas miliknya dan acara miliknya (lihat StaffAdminService).
@ApiTags('admin-staff')
@ApiBearerAuth()
@Roles(...MANAGER_ROLES)
@Controller('admin')
export class StaffAdminController {
  constructor(private readonly staff: StaffAdminService) {}

  @Post('staff')
  create(@Body() dto: CreateStaffDto, @CurrentUser() user: AuthenticatedUser) {
    return this.staff.create(dto, user);
  }

  @Get('staff')
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.staff.list(user);
  }

  @Patch('staff/:id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStaffDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.staff.update(id, dto, user);
  }

  @Put('events/:id/staff')
  assign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignStaffDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.staff.assign(id, dto.staffIds, user);
  }
}
