import { CbtOptionKey, CbtQuestion } from '../types';

export interface ParsedCbtQuestionDraft {
  id: string;
  questionText: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: CbtOptionKey;
}

export interface CbtParseResult {
  questions: ParsedCbtQuestionDraft[];
  warnings: string[];
}

const QUESTION_START_REGEX = /^(?:q(?:uestion)?\s*)?(\d{1,3})\s*[\.\)\:\-]\s+(.+)$/i;
const OPTION_LINE_REGEX = /^\s*\(?([A-Da-d])\)?[\.\)\:\-]\s+(.+)$/;
const ANSWER_LINE_REGEX = /^\s*(?:(?:objective|cbt)\s+)?(?:correct\s*answer|correct\s*option|answer\s*key|answer|ans|correct|key)\s*[:\-=\s]+\s*\(?([A-Da-d])\)?\s*[,\.]?\s*$/i;
const ANSWER_KEY_HEADER_REGEX = /^\s*(?:(?:objective|cbt|section\s+[a-z0-9]+)\s+)?(?:answer\s*key|answers?|marking\s*scheme|correct\s*answers?)\s*[:\-]?\s*$/i;
const MULTI_KEY_LINE_REGEX = /^\s*(?:(?:objective|cbt|section\s+[a-z0-9]+)\s+)?(?:answers?|answer\s*key|marking\s*scheme|correct\s*answers?)\s*[:\-]\s*(.+)$/i;
const PURE_KEY_PAIRS_LINE_REGEX = /^\s*(?:\d{1,3}\s*[\.\)\:\-\s]+\s*\(?[A-Da-d]\)?\s*(?:[,;\|]\s*|$))+$/i;

const createDraftId = (idx: number) =>
  `CBTQ-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

/**
 * Parses an answer key string such as:
 * "Objective Answer Key: 1-B, 2-C, 3-B, 4-B, 5-B, 6-C, 7-B, 8-B, 9-B, 10-B,"
 * or multi-line "1. B\n2. C" into a 1-based question number -> option letter map.
 */
export const parseObjectiveAnswerKey = (rawKeyText: string): Record<number, CbtOptionKey> => {
  const cleaned = (rawKeyText || '')
    .replace(/\r\n/g, '\n')
    .replace(/^\s*(?:(?:objective|cbt|section\s+[a-z0-9]+)\s+)?(?:answer\s*key|answers?|marking\s*scheme|correct\s*answers?)\s*[:\-]?/i, '')
    .trim();

  const map: Record<number, CbtOptionKey> = {};
  if (!cleaned) return map;

  const pairs = Array.from(
    cleaned.matchAll(/(?:^|[\s,;\|]+)(\d{1,3})\s*[\.\)\:\-\s]+\s*\(?([A-Da-d])\)?(?=\s*(?:[,;\.\|]|$)|\s+\d)/g)
  );
  for (const kp of pairs) {
    const qNum = parseInt(kp[1], 10);
    const ans = kp[2].toUpperCase() as CbtOptionKey;
    if (!Number.isNaN(qNum) && qNum > 0) {
      map[qNum] = ans;
    }
  }
  return map;
};

/**
 * Extracts inline options like "A) Cat  B) Dog  C) Bird  D) Fish" on a single line.
 */
const extractInlineOptions = (line: string): Partial<Record<CbtOptionKey, string>> | null => {
  const matches = Array.from(
    line.matchAll(/(?:^|\s)\(?([A-Da-d])\)?[\.\)]\s+([\s\S]*?)(?=(?:\s+\(?[A-Da-d]\)?[\.\)]\s+)|(?:\s+(?:Ans(?:wer)?|Correct|Key)\s*[:\-=])|$)/gi)
  );
  if (matches.length < 2) return null;

  const found: Partial<Record<CbtOptionKey, string>> = {};
  for (const m of matches) {
    const letter = m[1].toUpperCase() as CbtOptionKey;
    const text = (m[2] || '').trim();
    if (text) {
      found[letter] = text;
    }
  }
  return Object.keys(found).length >= 2 ? found : null;
};

/**
 * Extracts inline trailing answer marker like "... Answer: B" or "(Ans: C)".
 */
const extractTrailingAnswer = (line: string): { cleanedLine: string; answer?: CbtOptionKey } => {
  const inlineMatch = line.match(/\s*(?:\(|\[)?(?:correct\s*answer|correct\s*option|answer|ans|correct|key)\s*[:\-=]\s*\(?([A-Da-d])\)?(?:\)|\])?\s*$/i);
  if (!inlineMatch) {
    return { cleanedLine: line };
  }
  const answer = inlineMatch[1].toUpperCase() as CbtOptionKey;
  const cleanedLine = line.slice(0, inlineMatch.index).trim();
  return { cleanedLine, answer };
};

/**
 * Parses bulk pasted objective questions (1. ..., A) ..., B) ..., C) ..., D) ..., Answer: B)
 * as well as an optional trailing Answer Key section (including "Objective Answer Key: 1-B, 2-C, ...")
 * into editable objective question drafts.
 */
export const parseBulkObjectiveQuestions = (rawText: string): CbtParseResult => {
  const normalized = (rawText || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return { questions: [], warnings: ['Paste objective questions above before parsing.'] };
  }

  const lines = normalized.split('\n');
  const answerKeyMap: Record<number, CbtOptionKey> = {};

  // Check if there is a trailing Answer Key section and parse it first
  let bodyLines = lines;
  const keyHeaderIdx = lines.findIndex(l => ANSWER_KEY_HEADER_REGEX.test(l.trim()));
  if (keyHeaderIdx !== -1) {
    const keySection = lines.slice(keyHeaderIdx + 1).join('\n');
    bodyLines = lines.slice(0, keyHeaderIdx);
    Object.assign(answerKeyMap, parseObjectiveAnswerKey(keySection));
  }

  interface WorkingQuestion {
    num: number;
    questionLines: string[];
    options: Partial<Record<CbtOptionKey, string>>;
    lastOptionKey: CbtOptionKey | null;
    correctOption?: CbtOptionKey;
  }

  const working: WorkingQuestion[] = [];
  let current: WorkingQuestion | null = null;
  let fallbackCounter = 1;
  let readingMultiLineKey = false;

  const pushCurrent = () => {
    if (current) {
      working.push(current);
      current = null;
    }
  };

  for (const rawLine of bodyLines) {
    const line = rawLine.trim();
    if (!line) {
      if (current) current.lastOptionKey = null;
      readingMultiLineKey = false;
      continue;
    }

    // Detect single-line or wrapped answer key summary such as:
    // "Objective Answer Key: 1-B, 2-C, 3-B, 4-B, 5-B, 6-C, 7-B, 8-B, 9-B, 10-B,"
    const multiKeyMatch = line.match(MULTI_KEY_LINE_REGEX);
    if (multiKeyMatch) {
      const parsedPairs = parseObjectiveAnswerKey(multiKeyMatch[1]);
      if (Object.keys(parsedPairs).length >= 1) {
        Object.assign(answerKeyMap, parsedPairs);
        readingMultiLineKey = true;
        if (current) current.lastOptionKey = null;
        continue;
      }
    }

    if (readingMultiLineKey && PURE_KEY_PAIRS_LINE_REGEX.test(line)) {
      Object.assign(answerKeyMap, parseObjectiveAnswerKey(line));
      continue;
    }
    readingMultiLineKey = false;

    // Also detect standalone key-pair lines at the bottom (e.g. "1-B, 2-C, 3-B, ...") even without header
    if (PURE_KEY_PAIRS_LINE_REGEX.test(line) && /\d+\s*[\.\)\:\-\s]+\s*\(?[A-Da-d]\)?\s*[,;\|]/.test(line)) {
      const parsedPairs = parseObjectiveAnswerKey(line);
      if (Object.keys(parsedPairs).length >= 2) {
        Object.assign(answerKeyMap, parsedPairs);
        if (current) current.lastOptionKey = null;
        continue;
      }
    }

    // Check standalone Answer line e.g. "Answer: B"
    const ansMatch = line.match(ANSWER_LINE_REGEX);
    if (ansMatch && current) {
      current.correctOption = ansMatch[1].toUpperCase() as CbtOptionKey;
      current.lastOptionKey = null;
      continue;
    }

    // Check new numbered question start e.g. "1. What is ...?"
    const qMatch = line.match(QUESTION_START_REGEX);
    if (qMatch) {
      pushCurrent();
      const num = parseInt(qMatch[1], 10) || fallbackCounter++;
      const { cleanedLine, answer } = extractTrailingAnswer(qMatch[2].trim());
      current = {
        num,
        questionLines: cleanedLine ? [cleanedLine] : [],
        options: {},
        lastOptionKey: null,
        correctOption: answer
      };
      continue;
    }

    // Check inline options e.g. "A) One  B) Two  C) Three  D) Four"
    const { cleanedLine: lineWithoutTrailingAns, answer: inlineAns } = extractTrailingAnswer(line);
    const inlineOpts = extractInlineOptions(lineWithoutTrailingAns);
    if (inlineOpts) {
      if (!current) {
        current = {
          num: fallbackCounter++,
          questionLines: [],
          options: {},
          lastOptionKey: null
        };
      }
      Object.assign(current.options, inlineOpts);
      if (inlineAns) current.correctOption = inlineAns;
      current.lastOptionKey = null;
      continue;
    }

    // Check single option line e.g. "A) Lagos"
    const optMatch = lineWithoutTrailingAns.match(OPTION_LINE_REGEX);
    if (optMatch) {
      if (!current) {
        current = {
          num: fallbackCounter++,
          questionLines: [],
          options: {},
          lastOptionKey: null
        };
      }
      const letter = optMatch[1].toUpperCase() as CbtOptionKey;
      let optText = optMatch[2].trim();
      if (optText.endsWith('*') && !current.correctOption) {
        optText = optText.slice(0, -1).trim();
        current.correctOption = letter;
      }
      current.options[letter] = optText;
      current.lastOptionKey = letter;
      if (inlineAns) current.correctOption = inlineAns;
      continue;
    }

    // Continuation text for either an active option or the question prompt
    if (!current) {
      current = {
        num: fallbackCounter++,
        questionLines: [lineWithoutTrailingAns],
        options: {},
        lastOptionKey: null,
        correctOption: inlineAns
      };
    } else if (current.lastOptionKey) {
      current.options[current.lastOptionKey] = `${current.options[current.lastOptionKey] || ''} ${lineWithoutTrailingAns}`.trim();
      if (inlineAns) current.correctOption = inlineAns;
    } else {
      current.questionLines.push(lineWithoutTrailingAns);
      if (inlineAns) current.correctOption = inlineAns;
    }
  }

  pushCurrent();

  const warnings: string[] = [];
  const questions: ParsedCbtQuestionDraft[] = working
    .filter(w => w.questionLines.length > 0 || Object.keys(w.options).length > 0)
    .map((w, idx) => {
      const prompt = w.questionLines.join(' ').trim() || `Question ${idx + 1}`;
      const mappedAnswer = w.correctOption || answerKeyMap[w.num] || answerKeyMap[idx + 1];
      if (!mappedAnswer) {
        warnings.push(`Question ${idx + 1}: No answer marker found — defaulted to Option A. Please verify.`);
      }
      if (!w.options.A || !w.options.B || !w.options.C || !w.options.D) {
        warnings.push(`Question ${idx + 1}: Some options (A–D) were missing and left blank for editing.`);
      }
      return {
        id: createDraftId(idx + 1),
        questionText: prompt,
        optionA: w.options.A || '',
        optionB: w.options.B || '',
        optionC: w.options.C || '',
        optionD: w.options.D || '',
        correctOption: mappedAnswer || 'A'
      };
    });

  if (questions.length === 0) {
    warnings.push('No structured questions detected. Ensure questions start like "1. Question text" followed by options "A) ...", "B) ...", "C) ...", "D) ...".');
  }

  return { questions, warnings };
};

export const draftsToCbtQuestions = (drafts: ParsedCbtQuestionDraft[], examId: string): CbtQuestion[] =>
  drafts.map((d, idx) => ({
    id: d.id || createDraftId(idx + 1),
    examId,
    questionText: d.questionText.trim(),
    optionA: d.optionA.trim(),
    optionB: d.optionB.trim(),
    optionC: d.optionC.trim(),
    optionD: d.optionD.trim(),
    correctOption: d.correctOption || 'A',
    questionOrder: idx + 1
  }));
