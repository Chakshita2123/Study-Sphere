import { describe, expect, it, vi } from 'vitest';
import * as geminiConfig from '../config/gemini';
import {
  generateQuizWithAi,
  parseAndValidateQuizJson,
  sanitizeAiInput,
} from '../services/aiAssistant.service';

describe('aiAssistant.service quiz JSON validation', () => {
  it('accepts valid strict quiz JSON with 4 options, valid correctIndex, and modelAnswer', () => {
    const raw = JSON.stringify({
      mcqs: [
        {
          id: 'mcq_1',
          question: 'Which scheduling algorithm can cause starvation for long processes?',
          options: ['Round Robin', 'FCFS', 'SJF', 'FIFO'],
          correctIndex: 2,
          explanation: 'Shortest Job First continuously favors short jobs, starving longer ones.',
        },
      ],
      shortAnswers: [
        {
          id: 'sa_1',
          question: 'Explain the difference between a mutex and a binary semaphore.',
          modelAnswer:
            'A mutex enforces ownership so only the locking thread can unlock it, whereas a binary semaphore can be signaled by another thread.',
          keyPoints: ['Ownership semantics', 'Signaling across threads'],
        },
      ],
    });

    const parsed = parseAndValidateQuizJson(raw);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.mcqs[0]!.correctIndex).toBe(2);
      expect(parsed.data.shortAnswers[0]!.modelAnswer).toContain('ownership');
    }
  });

  it('rejects malformed JSON strings safely', () => {
    const parsed = parseAndValidateQuizJson('Here is your quiz: { mcqs: [broken');
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.code).toBe('AI_INVALID_JSON');
    }
  });

  it('rejects out-of-range correctIndex, non-integer correctIndex, and invalid option counts', () => {
    const outOfRange = JSON.stringify({
      mcqs: [
        {
          id: 'mcq_1',
          question: 'Which normal form removes transitive dependencies?',
          options: ['1NF', '2NF', '3NF', 'BCNF'],
          correctIndex: 4, // invalid: only 0..3 allowed
          explanation: '3NF eliminates transitive dependencies on non-prime attributes.',
        },
      ],
      shortAnswers: [
        {
          id: 'sa_1',
          question: 'Define BCNF in one sentence.',
          modelAnswer: 'Every non-trivial functional dependency has a superkey on its left-hand side.',
          keyPoints: ['Superkey determinant'],
        },
      ],
    });

    const negativeIndex = JSON.stringify({
      mcqs: [
        {
          id: 'mcq_1',
          question: 'Which normal form removes transitive dependencies?',
          options: ['1NF', '2NF', '3NF', 'BCNF'],
          correctIndex: -1,
          explanation: '3NF eliminates transitive dependencies.',
        },
      ],
      shortAnswers: [
        {
          id: 'sa_1',
          question: 'Define BCNF in one sentence.',
          modelAnswer: 'Every non-trivial functional dependency has a superkey on its left-hand side.',
          keyPoints: ['Superkey determinant'],
        },
      ],
    });

    const wrongOptionsCount = JSON.stringify({
      mcqs: [
        {
          id: 'mcq_1',
          question: 'Which normal form removes partial dependencies?',
          options: ['1NF', '2NF', '3NF'], // only 3 options
          correctIndex: 1,
          explanation: '2NF removes partial dependencies.',
        },
      ],
      shortAnswers: [
        {
          id: 'sa_1',
          question: 'What is a candidate key?',
          modelAnswer: 'A minimal superkey that uniquely identifies each tuple.',
          keyPoints: ['Minimal superkey'],
        },
      ],
    });

    for (const payload of [outOfRange, negativeIndex, wrongOptionsCount]) {
      const parsed = parseAndValidateQuizJson(payload);
      expect(parsed.ok).toBe(false);
      if (!parsed.ok) {
        expect(parsed.code).toBe('AI_SCHEMA_MISMATCH');
      }
    }
  });

  it('sanitizes control characters and enforces input length limits', () => {
    const clean = sanitizeAiInput('  ```json\nBinary\u0000   Search\n\n\n\nTrees```  ', 20);
    expect(clean).toBe('json\nBinary Search\n\n');
    expect(clean.length).toBeLessThanOrEqual(20);
  });

  it('retries once when Gemini returns invalid quiz JSON and succeeds on the second attempt', async () => {
    vi.restoreAllMocks();
    const validPayload = JSON.stringify({
      mcqs: [
        {
          id: 'mcq_1',
          question: 'What is the worst-case lookup time of a balanced AVL tree?',
          options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
          correctIndex: 1,
          explanation: 'AVL height is O(log n), bounding lookup to O(log n).',
        },
      ],
      shortAnswers: [
        {
          id: 'sa_1',
          question: 'Why are AVL rotations needed after insertion?',
          modelAnswer: 'Rotations restore the balance factor invariant of [-1, 1] at ancestor nodes.',
          keyPoints: ['Balance factor [-1, 1]'],
        },
      ],
    });

    const generateContent = vi
      .fn()
      .mockResolvedValueOnce({ text: '{ invalid json' })
      .mockResolvedValueOnce({ text: validPayload });

    vi.spyOn(geminiConfig, 'getGeminiClient').mockReturnValue({
      models: { generateContent },
    } as never);
    vi.spyOn(geminiConfig, 'getGeminiModelName').mockReturnValue('gemini-2.5-flash');

    const result = await generateQuizWithAi('507f1f77bcf86cd799439011', {
      topic: 'AVL Trees',
      count: 3,
      difficulty: 'medium',
    });

    expect(generateContent).toHaveBeenCalledTimes(2);
    expect(result.mcqs).toHaveLength(1);
    expect(result.shortAnswers[0]!.modelAnswer).toContain('balance factor');
  });
});
