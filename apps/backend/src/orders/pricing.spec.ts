import { priceOrder } from './pricing';

const line = (id: string, quantity: number, unitPrice: number) => ({ ticketCategoryId: id, quantity, unitPrice });

describe('priceOrder — biaya platform ditambahkan di atas harga tiket', () => {
  it('contoh: harga tiket 120 + biaya 5 = pembeli membayar 125 (penyelenggara 120, platform 5)', () => {
    const r = priceOrder([line('a', 1, 120)], 5);
    expect(r.totalAmount).toBe(125);
    expect(r.ticketAmount).toBe(120);
    expect(r.platformFeeAmount).toBe(5);
    expect(r.lines[0]).toMatchObject({ subtotal: 120, feePerTicket: 5, feeSubtotal: 5 });
  });

  it('biaya dikenakan per tiket: 3 tiket x 120 + 3 x 5', () => {
    const r = priceOrder([line('a', 3, 120)], 5);
    expect(r).toMatchObject({ ticketAmount: 360, platformFeeAmount: 15, totalAmount: 375 });
  });

  it('beberapa kategori dalam satu order dijumlahkan', () => {
    const r = priceOrder([line('a', 2, 100_000), line('b', 1, 300_000)], 5_000);
    expect(r.ticketAmount).toBe(500_000);
    expect(r.platformFeeAmount).toBe(15_000); // 3 tiket x 5.000
    expect(r.totalAmount).toBe(515_000);
    expect(r.lines.map((l) => l.feeSubtotal)).toEqual([10_000, 5_000]);
  });

  it('biaya 0: total sama dengan harga tiket (perilaku sebelum fitur ini)', () => {
    const r = priceOrder([line('a', 2, 150_000)], 0);
    expect(r).toMatchObject({ platformFeeAmount: 0, totalAmount: 300_000, ticketAmount: 300_000 });
  });

  it('tiket gratis tetap dikenai biaya per tiket (berlaku pada setiap pembelian tiket)', () => {
    const r = priceOrder([line('a', 2, 0)], 5_000);
    expect(r).toMatchObject({ ticketAmount: 0, platformFeeAmount: 10_000, totalAmount: 10_000 });
  });

  it('invarian: total = jumlah subtotal + jumlah feeSubtotal, dan platformFee = fee x jumlah tiket', () => {
    for (const fee of [0, 1, 5, 4_999, 5_000, 1_000_000]) {
      const lines = [line('a', 1, 120), line('b', 4, 99_999), line('c', 5, 0)];
      const r = priceOrder(lines, fee);
      expect(r.totalAmount).toBe(r.lines.reduce((s, l) => s + l.subtotal + l.feeSubtotal, 0));
      expect(r.platformFeeAmount).toBe(fee * 10);
      expect(Number.isInteger(r.totalAmount)).toBe(true);
    }
  });

  it('biaya tidak valid (negatif atau pecahan) ditolak', () => {
    expect(() => priceOrder([line('a', 1, 100)], -1)).toThrow(RangeError);
    expect(() => priceOrder([line('a', 1, 100)], 2.5)).toThrow(RangeError);
  });
});
