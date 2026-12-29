-- AlterTable
ALTER TABLE "orders" ADD COLUMN "platformFeeAmount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "order_items" ADD COLUMN "feePerTicket" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "feeSubtotal" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "platform_settings" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "platform_settings_pkey" PRIMARY KEY ("key")
);

-- Integrity constraints (not expressible in Prisma schema)
ALTER TABLE "orders" ADD CONSTRAINT "orders_platform_fee_nonneg" CHECK ("platformFeeAmount" >= 0);
ALTER TABLE "order_items"
  ADD CONSTRAINT "order_items_fee_nonneg" CHECK ("feePerTicket" >= 0 AND "feeSubtotal" >= 0);
