export interface PriceInputLine {
  ticketCategoryId: string;
  quantity: number;
  /** Harga tiket yang ditetapkan penyelenggara (Rupiah). */
  unitPrice: number;
}

export interface PricedLine extends PriceInputLine {
  /** Harga tiket x jumlah: pendapatan penyelenggara. */
  subtotal: number;
  /** Biaya platform per tiket saat pembelian (snapshot). */
  feePerTicket: number;
  /** Biaya platform x jumlah: keuntungan platform. */
  feeSubtotal: number;
}

/**
 * Biaya platform ditambahkan DI ATAS harga tiket dan dikenakan pada setiap tiket:
 *   harga tiket 120 + biaya 5 -> pembeli membayar 125; penyelenggara menerima 120; platform menerima 5.
 * Semua angka bilangan bulat Rupiah, sehingga total = jumlah harga tiket + jumlah biaya persis (tanpa pembulatan).
 */
export function priceOrder(lines: PriceInputLine[], feePerTicket: number) {
  if (!Number.isInteger(feePerTicket) || feePerTicket < 0) {
    throw new RangeError('feePerTicket harus bilangan bulat >= 0');
  }
  const priced: PricedLine[] = lines.map((l) => ({
    ...l,
    subtotal: l.unitPrice * l.quantity,
    feePerTicket,
    feeSubtotal: feePerTicket * l.quantity,
  }));
  const ticketAmount = priced.reduce((s, l) => s + l.subtotal, 0);
  const platformFeeAmount = priced.reduce((s, l) => s + l.feeSubtotal, 0);
  return { lines: priced, ticketAmount, platformFeeAmount, totalAmount: ticketAmount + platformFeeAmount };
}
