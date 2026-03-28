-- CreateTable
CREATE TABLE "health_syncs" (
    "id"          TEXT NOT NULL,
    "userId"      TEXT NOT NULL DEFAULT 'default',
    "source"      TEXT NOT NULL DEFAULT 'apple_health',
    "capturedAt"  TIMESTAMP(3) NOT NULL,
    "restingHr"   DOUBLE PRECISION,
    "sleepHours"  DOUBLE PRECISION,
    "rawJson"     JSONB NOT NULL,
    "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "health_syncs_pkey" PRIMARY KEY ("id")
);
