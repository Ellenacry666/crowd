import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';
import { MAX_FEE_PER_TICKET } from '../platform-settings.service';

export class UpdateFeeDto {
  /** Biaya platform per tiket, bilangan bulat Rupiah. 0 = tanpa biaya. */
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_FEE_PER_TICKET)
  feePerTicket!: number;
}
