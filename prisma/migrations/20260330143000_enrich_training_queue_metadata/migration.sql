CREATE TABLE IF NOT EXISTS "TrainingQueue" (
    "id" TEXT NOT NULL,
    "imageUrl" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "deviceId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "processedAt" TIMESTAMP(3),
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TrainingQueue_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "TrainingQueue"
ADD COLUMN IF NOT EXISTS "imageHash" TEXT,
ADD COLUMN IF NOT EXISTS "recognitionId" TEXT,
ADD COLUMN IF NOT EXISTS "businessName" TEXT,
ADD COLUMN IF NOT EXISTS "source" TEXT,
ADD COLUMN IF NOT EXISTS "labelQuality" TEXT,
ADD COLUMN IF NOT EXISTS "confidence" DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS "metadata" JSONB;

CREATE INDEX IF NOT EXISTS "TrainingQueue_status_idx" ON "TrainingQueue"("status");
CREATE INDEX IF NOT EXISTS "TrainingQueue_deviceId_idx" ON "TrainingQueue"("deviceId");
CREATE INDEX IF NOT EXISTS "TrainingQueue_createdAt_idx" ON "TrainingQueue"("createdAt");
CREATE INDEX IF NOT EXISTS "TrainingQueue_imageHash_idx" ON "TrainingQueue"("imageHash");
CREATE INDEX IF NOT EXISTS "TrainingQueue_recognitionId_idx" ON "TrainingQueue"("recognitionId");
CREATE INDEX IF NOT EXISTS "TrainingQueue_source_idx" ON "TrainingQueue"("source");
CREATE INDEX IF NOT EXISTS "TrainingQueue_labelQuality_idx" ON "TrainingQueue"("labelQuality");
