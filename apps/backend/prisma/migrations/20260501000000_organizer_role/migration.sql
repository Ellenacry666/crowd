-- AlterEnum
ALTER TYPE "Role" ADD VALUE 'ORGANIZER';

-- AlterTable
ALTER TABLE "users" ADD COLUMN "organizerId" UUID;

-- AlterTable
ALTER TABLE "events" ADD COLUMN "organizerId" UUID;

-- CreateIndex
CREATE INDEX "users_organizerId_idx" ON "users"("organizerId");

-- CreateIndex
CREATE INDEX "events_organizerId_idx" ON "events"("organizerId");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_organizerId_fkey" FOREIGN KEY ("organizerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_organizerId_fkey" FOREIGN KEY ("organizerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
