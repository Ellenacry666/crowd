import { Injectable } from '@nestjs/common';
import { OrderStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PlatformSettingsService } from './platform-settings.service';

/** Dashboard keuntungan platform: biaya platform dari order PAID, per acara. Hanya untuk ADMIN. */
@Injectable()
export class ProfitService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: PlatformSettingsService,
  ) {}

  async dashboard() {
    const [feePerTicket, sums, events] = await Promise.all([
      this.settings.getFeePerTicket(),
      this.prisma.orderItem.groupBy({
        by: ['ticketCategoryId'],
        where: { order: { status: OrderStatus.PAID } },
        _sum: { quantity: true, subtotal: true, feeSubtotal: true },
      }),
      this.prisma.event.findMany({
        select: {
          id: true,
          title: true,
          status: true,
          startAt: true,
          organizer: { select: { id: true, name: true } },
          ticketCategories: { select: { id: true } },
        },
        orderBy: { startAt: 'desc' },
      }),
    ]);

    const byCategory = new Map(sums.map((r) => [r.ticketCategoryId, r._sum]));
    const rows = events.map((e) => {
      let ticketsSold = 0;
      let organizerRevenue = 0;
      let platformFee = 0;
      for (const c of e.ticketCategories) {
        const s = byCategory.get(c.id);
        ticketsSold += s?.quantity ?? 0;
        organizerRevenue += s?.subtotal ?? 0;
        platformFee += s?.feeSubtotal ?? 0;
      }
      return {
        eventId: e.id,
        title: e.title,
        status: e.status,
        startAt: e.startAt,
        organizer: e.organizer,
        ticketsSold,
        organizerRevenue,
        platformFee,
        grossReceipts: organizerRevenue + platformFee,
      };
    });

    const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((a, r) => a + f(r), 0);
    return {
      generatedAt: new Date().toISOString(),
      feePerTicket,
      totals: {
        platformFee: sum((r) => r.platformFee),
        organizerRevenue: sum((r) => r.organizerRevenue),
        grossReceipts: sum((r) => r.grossReceipts),
        ticketsSold: sum((r) => r.ticketsSold),
        eventCount: rows.length,
        eventsWithSales: rows.filter((r) => r.ticketsSold > 0).length,
      },
      events: rows,
    };
  }
}
