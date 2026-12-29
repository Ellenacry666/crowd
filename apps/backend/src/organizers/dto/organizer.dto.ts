import { CreateStaffDto, UpdateStaffDto } from '../../staff-admin/dto/staff.dto';

/** Aturan nama, email, dan password sama dengan akun petugas. */
export class CreateOrganizerDto extends CreateStaffDto {}
export class UpdateOrganizerDto extends UpdateStaffDto {}
