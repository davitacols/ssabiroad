CREATE TABLE "RecognitionDecision" (
    "id" TEXT NOT NULL,
    "recognitionId" TEXT,
    "inputHash" TEXT,
    "userId" TEXT,
    "imageSource" TEXT NOT NULL DEFAULT 'production',
    "decisionOutcome" TEXT NOT NULL,
    "answered" BOOLEAN NOT NULL DEFAULT false,
    "hardAbstained" BOOLEAN NOT NULL DEFAULT false,
    "softAbstained" BOOLEAN NOT NULL DEFAULT false,
    "finalMethod" TEXT,
    "finalConfidence" DOUBLE PRECISION,
    "normalizedConfidence" DOUBLE PRECISION,
    "finalLat" DOUBLE PRECISION,
    "finalLng" DOUBLE PRECISION,
    "triggerTags" JSONB,
    "rejectedCandidates" JSONB,
    "moduleConfidences" JSONB,
    "evidenceAvailability" JSONB,
    "routeMetadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecognitionDecision_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RecognitionDecision_recognitionId_key" ON "RecognitionDecision"("recognitionId");
CREATE INDEX "RecognitionDecision_decisionOutcome_idx" ON "RecognitionDecision"("decisionOutcome");
CREATE INDEX "RecognitionDecision_answered_idx" ON "RecognitionDecision"("answered");
CREATE INDEX "RecognitionDecision_hardAbstained_idx" ON "RecognitionDecision"("hardAbstained");
CREATE INDEX "RecognitionDecision_softAbstained_idx" ON "RecognitionDecision"("softAbstained");
CREATE INDEX "RecognitionDecision_finalMethod_idx" ON "RecognitionDecision"("finalMethod");
CREATE INDEX "RecognitionDecision_createdAt_idx" ON "RecognitionDecision"("createdAt");
CREATE INDEX "RecognitionDecision_inputHash_idx" ON "RecognitionDecision"("inputHash");

ALTER TABLE "RecognitionDecision"
ADD CONSTRAINT "RecognitionDecision_recognitionId_fkey"
FOREIGN KEY ("recognitionId") REFERENCES "location_recognitions"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
