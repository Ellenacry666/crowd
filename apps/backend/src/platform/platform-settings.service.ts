import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export const FEE_KEY = 'platformFeePerTicket';
/** Nilai awal bila admin belum menyetel dan env PLATFORM_FEE_PER_TICKET tidak diisi. */
export const DEFAULT_FEE_PER_TICKET = 5000;
export const MAX_FEE_PER_TICKET = 1_000_000;

function parseFee(raw: string | undefined | null): number | null {
  if (raw === undefined || raw === null || raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 && n <= MAX_FEE_PER_TICKET ? n : null;
}

/** Biaya platform per tiket (flat, Rupiah). Disimpan di database agar admin dapat mengubahnya tanpa deploy ulang. */
@Injectable()
export class PlatformSettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getFeePerTicket(): Promise<number> {
    const row = await this.prisma.platformSetting.findUnique({ where: { key: FEE_KEY } });
    return parseFee(row?.value) ?? parseFee(process.env.PLATFORM_FEE_PER_TICKET) ?? DEFAULT_FEE_PER_TICKET;
  }

  /** Hanya berlaku untuk pembelian berikutnya; order yang sudah ada menyimpan biayanya sendiri. */
  async setFeePerTicket(value: number): Promise<number> {
    if (!Number.isInteger(value) || value < 0 || value > MAX_FEE_PER_TICKET) {
      throw new RangeError('Biaya platform harus bilangan bulat 0 sampai 1.000.000');
    }
    await this.prisma.platformSetting.upsert({
      where: { key: FEE_KEY },
      update: { value: String(value) },
      create: { key: FEE_KEY, value: String(value) },
    });
    return value;
  }
}
