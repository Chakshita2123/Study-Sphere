import type { PlanAiStatus, StudyMood } from '@shared/types/domain';
import { getGeminiClient, getGeminiModelName } from '../config/gemini';
import {
  geminiAdjustmentOperationSchema,
  geminiPlanAdjustmentSchema,
} from '../validators/plan.validator';
import {
  repackBlocksIntoWindows,
  type FreeWindow,
  type PackedStudyBlock,
} from './plannerSchedule.service';

export interface PlanRefinementResult {
  summary: string;
  blocks: PackedStudyBlock[];
  aiStatus: PlanAiStatus;
  usedFallback: boolean;
}

const GEMINI_TIMEOUT_MS = 9_000;

export function sanitizeUserNote(note?: string): string {
  if (!note) return '';
  return note
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/```+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 320);
}

function buildDeterministicSummary(
  blocks: PackedStudyBlock[],
  mood: StudyMood,
  userNote?: string,
): string {
  const studyBlocks = blocks.filter((b) => b.type === 'study');
  const totalStudyMinutes = studyBlocks.reduce((acc, b) => acc + b.durationMinutes, 0);
  const hoursLabel = (totalStudyMinutes / 60).toFixed(1).replace(/\.0$/, '');

  if (studyBlocks.length === 0) {
    return 'No pending study tasks found. Add subjects, assignments, or exams to generate a focused schedule.';
  }

  const topTitle = studyBlocks[0]?.title ?? 'your top priority';
  const moodSuffix = mood === 'tired' ? ' with shorter sprint pacing' : mood === 'energetic' ? ' with deep-work focus' : '';
  const cleanNote = sanitizeUserNote(userNote);
  const noteSuffix = cleanNote ? ` Note considered: "${cleanNote}".` : '';
  return `Planned ${studyBlocks.length} study block${
    studyBlocks.length === 1 ? '' : 's'
  } (${hoursLabel}h total)${moodSuffix}, starting with ${topTitle}.${noteSuffix}`;
}

function extractJsonText(rawText: string): string {
  const trimmed = rawText.trim();
  if (trimmed.startsWith('```')) {
    return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  return trimmed;
}

/**
 * Pure validator & constraint-safe applier for Gemini JSON plan refinements.
 * Invalid JSON or schema mismatches fall back cleanly; invalid or constraint-breaking
 * adjustments are ignored without altering existing task/time guarantees.
 */
export function applyGeminiRefinementOutput(params: {
  rawText: string;
  blocks: PackedStudyBlock[];
  freeWindows: FreeWindow[];
  availableHours: number;
  mood: StudyMood;
  userNote?: string;
}): PlanRefinementResult {
  const { rawText, blocks, freeWindows, availableHours, mood, userNote } = params;
  const fallbackSummary = buildDeterministicSummary(blocks, mood, userNote);

  try {
    const parsedJson: unknown = JSON.parse(extractJsonText(rawText));
    const validated = geminiPlanAdjustmentSchema.safeParse(parsedJson);
    if (!validated.success) {
      return {
        summary: fallbackSummary,
        blocks,
        aiStatus: 'fallback',
        usedFallback: true,
      };
    }

    const rationaleMap = new Map(
      validated.data.rationales.map((r) => [r.blockId, r.reason]),
    );

    const studyBlocks = blocks
      .filter((b) => b.type === 'study')
      .map((b) => ({
        ...b,
        reason: rationaleMap.get(b.blockId) ?? b.reason,
      }));

    // Apply only valid adjustments referencing existing study blockIds without breaking constraints
    let adjustedStudyBlocks = [...studyBlocks];
    let latestRepacked: PackedStudyBlock[] | null = null;

    for (const rawAdj of validated.data.adjustments) {
      const parsedAdj = geminiAdjustmentOperationSchema.safeParse(rawAdj);
      if (!parsedAdj.success) {
        continue;
      }

      const adj = parsedAdj.data;
      let candidateBlocks: PackedStudyBlock[] | null = null;

      if (adj.type === 'swap') {
        const idxA = adjustedStudyBlocks.findIndex((b) => b.blockId === adj.blockIdA);
        const idxB = adjustedStudyBlocks.findIndex((b) => b.blockId === adj.blockIdB);
        if (idxA !== -1 && idxB !== -1 && idxA !== idxB) {
          const next = [...adjustedStudyBlocks];
          const itemA = next[idxA]!;
          const itemB = next[idxB]!;
          next[idxA] = itemB;
          next[idxB] = itemA;
          candidateBlocks = next;
        }
      } else if (adj.type === 'shorten') {
        const idx = adjustedStudyBlocks.findIndex((b) => b.blockId === adj.blockId);
        if (idx !== -1) {
          const target = adjustedStudyBlocks[idx]!;
          if (adj.durationMinutes >= 25 && adj.durationMinutes < target.durationMinutes) {
            candidateBlocks = adjustedStudyBlocks.map((b, i) =>
              i === idx ? { ...b, durationMinutes: adj.durationMinutes } : b,
            );
          }
        }
      }

      if (candidateBlocks) {
        const repacked = repackBlocksIntoWindows({
          blocks: candidateBlocks,
          freeWindows,
          availableHours,
        });
        if (repacked) {
          adjustedStudyBlocks = candidateBlocks;
          latestRepacked = repacked;
        }
      }
    }

    if (latestRepacked) {
      return {
        summary: validated.data.summary,
        blocks: latestRepacked,
        aiStatus: 'ok',
        usedFallback: false,
      };
    }

    // Either no adjustments were needed or adjustments broke constraints -> keep original schedule with updated rationales
    const originalWithRationales = blocks.map((b) =>
      b.type === 'study' ? { ...b, reason: rationaleMap.get(b.blockId) ?? b.reason } : b,
    );

    return {
      summary: validated.data.summary,
      blocks: originalWithRationales,
      aiStatus: 'ok',
      usedFallback: false,
    };
  } catch {
    return {
      summary: fallbackSummary,
      blocks,
      aiStatus: 'fallback',
      usedFallback: true,
    };
  }
}

export async function refineStudyPlanWithGemini(params: {
  blocks: PackedStudyBlock[];
  freeWindows: FreeWindow[];
  availableHours: number;
  mood: StudyMood;
  userNote?: string;
}): Promise<PlanRefinementResult> {
  const { blocks, freeWindows, availableHours, mood, userNote } = params;
  const cleanNote = sanitizeUserNote(userNote);
  const fallbackSummary = buildDeterministicSummary(blocks, mood, cleanNote);

  const studyBlocks = blocks.filter((b) => b.type === 'study');
  if (studyBlocks.length === 0) {
    return { summary: fallbackSummary, blocks, aiStatus: 'ok', usedFallback: false };
  }

  const client = getGeminiClient();
  if (!client) {
    return { summary: fallbackSummary, blocks, aiStatus: 'fallback', usedFallback: true };
  }

  const prompt = [
    'You are StudySphere, an academic planner assistant.',
    'You receive an already-scheduled daily study plan with deterministic score breakdowns and optional student mood/note.',
    'Do NOT invent new tasks, subjects, or blockIds, and never schedule outside free windows.',
    'Return STRICT JSON ONLY matching this exact schema:',
    '{"summary":"1-sentence overview","rationales":[{"blockId":"string","reason":"1 sentence citing the score breakdown"}],"adjustments":[{"type":"swap","blockIdA":"string","blockIdB":"string"}]}',
    'Optional adjustments may ONLY use existing study blockIds with type "swap" or {"type":"shorten","blockId":"string","durationMinutes":25-90}.',
    '',
    `Mood: ${mood}`,
    `Available hours: ${availableHours}`,
    `Student note: ${cleanNote || 'None'}`,
    `Study blocks: ${JSON.stringify(
      studyBlocks.map((b) => ({
        blockId: b.blockId,
        subject: b.subjectName ?? b.subjectCode ?? 'Subject',
        title: b.title,
        taskRef: b.taskRef,
        startTime: b.startTime,
        endTime: b.endTime,
        durationMinutes: b.durationMinutes,
        score: b.score,
        scoreBreakdown: b.scoreBreakdown,
        deterministicReason: b.reason,
      })),
    )}`,
  ].join('\n');

  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
  try {
    const response = await Promise.race([
      client.models.generateContent({
        model: getGeminiModelName(),
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          temperature: 0.25,
        },
      }),
      new Promise<never>((_, reject) => {
        timeoutHandle = setTimeout(() => reject(new Error('Gemini request timed out')), GEMINI_TIMEOUT_MS);
      }),
    ]);

    const rawText = response.text;
    if (!rawText) {
      return { summary: fallbackSummary, blocks, aiStatus: 'fallback', usedFallback: true };
    }

    return applyGeminiRefinementOutput({
      rawText,
      blocks,
      freeWindows,
      availableHours,
      mood,
      userNote: cleanNote,
    });
  } catch {
    return { summary: fallbackSummary, blocks, aiStatus: 'fallback', usedFallback: true };
  } finally {
    if (timeoutHandle !== undefined) {
      clearTimeout(timeoutHandle);
    }
  }
}
