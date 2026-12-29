import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../common/decorators/roles.decorator';
import { CreateOrganizerDto, UpdateOrganizerDto } from './dto/organizer.dto';
import { OrganizersService } from './organizers.service';

@ApiTags('admin-organizers')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('admin/organizers')
export class OrganizersController {
  constructor(private readonly organizers: OrganizersService) {}

  @Post()
  create(@Body() dto: CreateOrganizerDto) {
    return this.organizers.create(dto);
  }

  @Get()
  list() {
    return this.organizers.list();
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateOrganizerDto) {
    return this.organizers.update(id, dto);
  }
}
