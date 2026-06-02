import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma-client';

export const runtime = 'nodejs';

function toEvaluationRow(decision: any) {
  const recognition = decision.location_recognitions;
  const feedback = recognition?.location_feedback;
  const finalLat = decision.finalLat ?? recognition?.latitude ?? null;
  const finalLng = decision.finalLng ?? recognition?.longitude ?? null;
  const groundTruthLat = feedback?.correctLat ?? null;
  const groundTruthLng = feedback?.correctLng ?? null;

  return {
    input_id: decision.id,
    recognition_id: decision.recognitionId,
    image_source: decision.imageSource,
    evaluated_at: decision.createdAt,
    answered: decision.answered,
    hard_abstained: decision.hardAbstained,
    soft_abstained: decision.softAbstained,
    decision_outcome: decision.decisionOutcome,
    final_method: decision.finalMethod,
    final_confidence: decision.finalConfidence,
    normalized_confidence: decision.normalizedConfidence,
    final_lat: finalLat,
    final_lng: finalLng,
    ground_truth_lat: groundTruthLat,
    ground_truth_lng: groundTruthLng,
    ground_truth_quality: feedback
      ? feedback.wasCorrect
        ? 'silver'
        : groundTruthLat !== null && groundTruthLng !== null
          ? 'silver'
          : 'bronze'
      : 'unknown',
    feedback_was_correct: feedback?.wasCorrect ?? null,
    feedback_correct_address: feedback?.correctAddress ?? null,
    trigger_tags: decision.triggerTags,
    rejected_candidates: decision.rejectedCandidates,
    module_confidences: decision.moduleConfidences,
    evidence_availability: decision.evidenceAvailability,
    route_metadata: decision.routeMetadata,
    image_hash: decision.inputHash ?? recognition?.imageHash ?? null,
    image_url: recognition?.imageUrl ?? null,
    user_id: decision.userId ?? recognition?.userId ?? null,
  };
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const limit = Math.min(Number(searchParams.get('limit') || 500), 5000);
  const format = searchParams.get('format') || 'json';
  const outcome = searchParams.get('outcome');
  const method = searchParams.get('method');
  const from = searchParams.get('from');
  const to = searchParams.get('to');

  const where: any = {};
  if (outcome) where.decisionOutcome = outcome;
  if (method) where.finalMethod = method;
  if (from || to) {
    where.createdAt = {};
    if (from) where.createdAt.gte = new Date(from);
    if (to) where.createdAt.lte = new Date(to);
  }

  const decisions = await (prisma as any).recognitionDecision.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: limit,
    include: {
      location_recognitions: {
        include: {
          location_feedback: true,
        },
      },
    },
  });

  const rows = decisions.map(toEvaluationRow);

  if (format === 'jsonl') {
    return new NextResponse(rows.map(row => JSON.stringify(row)).join('\n'), {
      headers: {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
      },
    });
  }

  return NextResponse.json({
    success: true,
    count: rows.length,
    rows,
  });
}
