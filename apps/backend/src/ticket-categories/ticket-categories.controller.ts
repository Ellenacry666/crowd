import { Body, Controller, Delete, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { MANAGER_ROLES, OwnershipService } from '../common/ownership/ownership.service';
import { AuthenticatedUser } from '../common/types/authenticated-user';
import { CreateTicketCategoryDto } from './dto/create-ticket-category.dto';
import { UpdateTicketCategoryDto } from './dto/update-ticket-category.dto';
import { TicketCategoriesService } from './ticket-categories.service';

@ApiTags('admin-ticket-categories')
@ApiBearerAuth()
@Roles(...MANAGER_ROLES)
@Controller('admin')
export class TicketCategoriesController {
  constructor(
    private readonly categories: TicketCategoriesService,
    private readonly ownership: OwnershipService,
  ) {}

  @Post('events/:eventId/ticket-categories')
  async create(
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Body() dto: CreateTicketCategoryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    await this.ownership.assertEvent(user, eventId);
    return this.categories.create(eventId, dto);
  }

  @Patch('ticket-categories/:id')
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTicketCategoryDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    await this.ownership.assertCategory(user, id);
    return this.categories.update(id, dto);
  }

  @Delete('ticket-categories/:id')
  @HttpCode(200)
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthenticatedUser) {
    await this.ownership.assertCategory(user, id);
    return this.categories.remove(id);
  }
}
