import { getGeminiClient, getGeminiModelName } from '../config/gemini';
import { geminiPlanAdjustmentSchema } from '../validators/plan.validator';
import {
  parseHHmmToMinutes,
  recalculateBlockTimestamps,
  type PackedStudyBlock,
} from './plannerSchedule.service';

export interface PlanRefinementResult {
  summary: string;
  blocks: PackedStudyBlock[];
  usedFallback: boolean;
}

function buildDeterministicSummary(blocks: PackedStudyBlock[], userNote?: string): string {
  const studyBlocks = blocks.filter((b) => b.type === 'study');
  const totalStudyMinutes = studyBlocks.reduce((acc, b) => acc + b.durationMinutes, 0);
  const hoursLabel = (totalStudyMinutes / 60).toFixed(1).replace(/\.0$/, '');

  if (studyBlocks.length === 0) {
    return 'No pending study tasks found. Add subjects, assignments, or exams to generate a focused schedule.';
  }

  const topTitle = studyBlocks[0]?.title ?? 'your top priority';
  const noteSuffix = userNote ? ` (Deterministic fallback applied for note: "${userNote}")` : '';
  return `Planned ${studyBlocks.length} focused study block${
    studyBlocks.length === 1 ? '' : 's'
  } (${hoursLabel}h total), prioritizing ${topTitle} based on deadlines, exams, difficulty, and attendance.${noteSuffix}`;
}

function extractJsonText(rawText: string): string {
  const trimmed = rawText.trim();
  if (trimmed.startsWith('```')) {
    return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  return trimmed;
}

export async function refineStudyPlanWithGemini(params: {
  blocks: PackedStudyBlock[];
  availableHours: number;
  userNote?: string;
}): Promise<PlanRefinementResult> {
  const { blocks, availableHours, userNote } = params;
  const fallbackSummary = buildDeterministicSummary(blocks, userNote);

  if (blocks.length === 0) {
    return { summary: fallbackSummary, blocks, usedFallback: false };
  }

  const client = getGeminiClient();
  if (!client) {
    return { summary: fallbackSummary, blocks, usedFallback: true };
  }

  const prompt = [
    'You are StudySphere, an academic productivity planner for college students.',
    'You receive a pre-scored, time-packed daily study schedule and an optional student note.',
    'Your job:',
    '1. Explain clearly why each block was chosen (reference urgency, exam weight, difficulty, or attendance).',
    '2. Adjust block order or phrasing thoughtfully based on the student note (e.g. if tired, start with lighter review or gentler framing; if energized, keep toughest tasks first).',
    '3. Keep EVERY blockId from the input list exactly once. Do NOT invent new blockIds or drop any blockId.',
    '4. Return STRICT JSON only matching this shape:',
    '{"summary":"string","blocks":[{"blockId":"string","title":"string","reason":"string","order":0}]}',
    '',
    `Available hours: ${availableHours}`,
    `Student note: ${userNote?.trim() || 'None'}`,
    `Input blocks: ${JSON.stringify(
      blocks.map((b, idx) => ({
        blockId: b.blockId,
        type: b.type,
        title: b.title,
        durationMinutes: b.durationMinutes,
        score: b.score,
        deterministicReason: b.reason,
        order: idx,
      })),
    )}`,
  ].join('\n');

  try {
    const response = await Promise.race([
      client.models.generateContent({
        model: getGeminiModelName(),
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          temperature: 0.3,
        },
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Gemini request timed out')), 12_000),
      ),
    ]);

    const rawText = response.text;
    if (!rawText) {
      return { summary: fallbackSummary, blocks, usedFallback: true };
    }

    const parsedJson: unknown = JSON.parse(extractJsonText(rawText));
    const validated = geminiPlanAdjustmentSchema.safeParse(parsedJson);
    if (!validated.success) {
      return { summary: fallbackSummary, blocks, usedFallback: true };
    }

    const originalMap = new Map(blocks.map((b, idx) => [b.blockId, { block: b, idx }]));
    const adjustmentMap = new Map(validated.data.blocks.map((a) => [a.blockId, a]));

    // Ensure exact 1-to-1 match of all blockIds
    if (
      validated.data.blocks.length !== blocks.length ||
      blocks.some((b) => !adjustmentMap.has(b.blockId))
    ) {
      return { summary: fallbackSummary, blocks, usedFallback: true };
    }

    const updatedBlocks = blocks
      .map((block) => {
        const adj = adjustmentMap.get(block.blockId)!;
        const originalIdx = originalMap.get(block.blockId)?.idx ?? 0;
        return {
          block: {
            ...block,
            title: adj.title || block.title,
            reason: adj.reason || block.reason,
          },
          order: adj.order ?? originalIdx,
        };
      })
      .sort((a, b) => a.order - b.order)
      .map((item) => item.block);

    const startMinutes = parseHHmmToMinutes(blocks[0]?.startTime ?? '09:00');
    const reTimed = recalculateBlockTimestamps(updatedBlocks, startMinutes);

    return {
      summary: validated.data.summary,
      blocks: reTimed,
      usedFallback: false,
    };
  } catch {
    return { summary: fallbackSummary, blocks, usedFallback: true };
  }
}
