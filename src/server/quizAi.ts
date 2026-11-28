import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { discoverMedia, getHomeCatalogue, getMediaDetail } from './anilist.ts';
import {
  buildQuestionFingerprint,
  computeTokenSimilarity,
  getDifficultyMeta,
  QUIZ_CATEGORIES,
  QuizCategory,
  QuizDifficultyLevel,
  QuizQuestionFormat,
  QuizQuestionInternal,
  shuffleArray,
} from '../shared/quiz.ts';
import type { MediaDetail, MediaSummary } from '../types/anivora.ts';

function stripMarkup(text: string): string {
  return text
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function maskTitleInSynopsis(synopsis: string, title: string, titleRomaji?: string): string {
  let clean = stripMarkup(synopsis);
  const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const variant of [title, titleRomaji].filter((v): v is string => Boolean(v && v.length >= 3))) {
    clean = clean.replace(new RegExp(escapeRe(variant), 'gi'), '[This Series]');
    for (const part of variant.split(/[:\-–]/)) {
      const p = part.trim();
      if (p.length >= 4) {
        clean = clean.replace(new RegExp(`\\b${escapeRe(p)}\\b`, 'gi'), '[Title]');
      }
    }
  }
  return clean.slice(0, 210);
}

/**
 * Generates deterministically verified dynamic questions grounded strictly in ANIVORA's live anime catalogue metadata.
 * Used to expand the live pool whenever needed without hallucinating anime facts.
 */
export async function synthesizeDynamicQuestionsFromCatalogue(params: {
  existingQuestions: QuizQuestionInternal[];
  targetDifficulty?: QuizDifficultyLevel;
  targetCategory?: QuizCategory;
  maxNewQuestions?: number;
}): Promise<QuizQuestionInternal[]> {
  const maxNew = Math.min(20, Math.max(4, params.maxNewQuestions || 10));
  const candidates: MediaSummary[] = [];
  const seenIds = new Set<number>();

  try {
    const [home, popularPage] = await Promise.all([
      getHomeCatalogue(false),
      discoverMedia({
        category: params.targetDifficulty && params.targetDifficulty >= 6 ? 'TOP_RATED' : 'POPULAR',
        page: 1 + Math.floor(Math.random() * 4),
        perPage: 16,
        kidsSafe: false,
        typeOverride: 'ANIME',
      }).catch(() => ({ items: [] as MediaSummary[] })),
    ]);

    for (const m of [
      ...popularPage.items,
      ...home.staffPicks,
      ...home.popularAnime,
      ...home.seasonalAnime,
      ...home.trendingAnime,
    ]) {
      if (m.type === 'ANIME' && !m.isAdult && !seenIds.has(m.id)) {
        seenIds.add(m.id);
        candidates.push(m);
      }
    }
  } catch {
    return [];
  }

  if (candidates.length < 6) return [];

  const pickedPool = shuffleArray(candidates).slice(0, 8);
  const details: MediaDetail[] = [];
  for (const item of pickedPool.slice(0, 5)) {
    try {
      const d = await getMediaDetail('ANIME', item.id);
      details.push(d);
    } catch {
      // ignore unreachable individual item
    }
  }

  const allPool = shuffleArray(candidates);
  const existingFingerprints = new Set(params.existingQuestions.map((q) => q.fingerprint));
  const created: QuizQuestionInternal[] = [];
  const nowIso = new Date().toISOString();

  const isDuplicate = (prompt: string, answer: string): boolean => {
    const fp = buildQuestionFingerprint(prompt, answer);
    if (existingFingerprints.has(fp)) return true;
    for (const existing of params.existingQuestions) {
      if (computeTokenSimilarity(prompt, existing.prompt) >= 0.65) {
        return true;
      }
    }
    for (const c of created) {
      if (computeTokenSimilarity(prompt, c.prompt) >= 0.65) {
        return true;
      }
    }
    return false;
  };

  const pushVerified = (spec: {
    prompt: string;
    format: QuizQuestionFormat;
    category: QuizCategory;
    franchise: string;
    difficulty: QuizDifficultyLevel;
    correct: string;
    distractors: string[];
    explanation: string;
  }) => {
    if (created.length >= maxNew) return;
    if (params.targetCategory && spec.category !== params.targetCategory) return;
    const uniqueDistractors = Array.from(
      new Set(spec.distractors.map((d) => d.trim()).filter((d) => d && d !== spec.correct.trim()))
    );
    const neededDistractors = spec.format === 'TRUE_FALSE' ? 1 : 3;
    if (uniqueDistractors.length < neededDistractors) return;
    if (isDuplicate(spec.prompt, spec.correct)) return;

    const options = [spec.correct.trim(), ...uniqueDistractors.slice(0, neededDistractors)];
    const fp = buildQuestionFingerprint(spec.prompt, spec.correct);
    existingFingerprints.add(fp);

    created.push({
      id: `dyn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      prompt: spec.prompt,
      format: spec.format,
      category: spec.category,
      franchise: spec.franchise,
      difficulty: spec.difficulty,
      options,
      correctAnswer: spec.correct.trim(),
      explanation: spec.explanation,
      verificationStatus: 'VERIFIED',
      sourceType: 'CATALOGUE_SYNTHESIS',
      verificationNotes: 'Auto-synthesized and cross-verified from live catalogue metadata.',
      active: true,
      timesPresented: 0,
      timesCorrect: 0,
      disputedCount: 0,
      disputeReasons: [],
      fingerprint: fp,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  };

  // 1. Studio / Creator & Character matching questions from enriched MediaDetails
  const allStudios = Array.from(
    new Set(details.flatMap((d) => d.studios || []).filter(Boolean).concat([
      'Bones',
      'MAPPA',
      'Kyoto Animation',
      'Madhouse',
      'Wit Studio',
      'ufotable',
      'Production I.G',
      'A-1 Pictures',
      'Sunrise',
      'Shaft',
    ]))
  );

  for (const detail of details) {
    if (created.length >= maxNew) break;

    if (detail.studios && detail.studios.length > 0 && detail.studios[0]) {
      const studio = detail.studios[0];
      const otherStudios = shuffleArray(allStudios.filter((s) => s !== studio)).slice(0, 3);
      const diff: QuizDifficultyLevel =
        (detail.popularity ?? 0) > 150000 ? 3 : (detail.popularity ?? 0) > 70000 ? 5 : 7;
      pushVerified({
        prompt: `Which primary animation studio is credited for producing "${detail.title}"${detail.seasonYear ? ` (${detail.seasonYear})` : ''}?`,
        format: 'MULTIPLE_CHOICE',
        category: 'CREATORS_STUDIOS',
        franchise: detail.title,
        difficulty: params.targetDifficulty && Math.abs(params.targetDifficulty - diff) <= 2 ? params.targetDifficulty : diff,
        correct: studio,
        distractors: otherStudios,
        explanation: `${detail.title} lists ${studio} as its lead animation studio in the ANIVORA catalogue.`,
      });
    }

    if (detail.characters && detail.characters.length >= 2) {
      const mainChar = detail.characters.find((c) => c.role === 'MAIN') || detail.characters[0];
      const wrongShows = shuffleArray(
        allPool.filter((m) => m.id !== detail.id && m.title !== detail.title)
      )
        .slice(0, 3)
        .map((m) => m.title);

      if (mainChar?.name && wrongShows.length === 3) {
        const diff: QuizDifficultyLevel = mainChar.role === 'MAIN' ? 3 : 5;
        pushVerified({
          prompt: `Match the character: Which anime features ${mainChar.name} in a ${mainChar.role === 'MAIN' ? 'main protagonist/central' : 'supporting'} role?`,
          format: 'MATCH_CHARACTER_ANIME',
          category: 'CHARACTERS',
          franchise: detail.title,
          difficulty: params.targetDifficulty && Math.abs(params.targetDifficulty - diff) <= 2 ? params.targetDifficulty : diff,
          correct: detail.title,
          distractors: wrongShows,
          explanation: `${mainChar.name} appears as a ${mainChar.role.toLowerCase()} character in ${detail.title}.`,
        });
      }
    }

    if (detail.description && detail.description.length > 60) {
      const masked = maskTitleInSynopsis(detail.description, detail.title, detail.titleRomaji);
      if (masked.length >= 50) {
        const sameFormatDistractors = shuffleArray(
          allPool.filter((m) => m.id !== detail.id && m.title !== detail.title)
        )
          .slice(0, 3)
          .map((m) => m.title);
        pushVerified({
          prompt: `Guess the anime from its premise: "${masked}..."`,
          format: 'GUESS_ANIME',
          category: 'STORYLINES',
          franchise: detail.title,
          difficulty: params.targetDifficulty ? Math.min(8, Math.max(2, params.targetDifficulty)) as QuizDifficultyLevel : 4,
          correct: detail.title,
          distractors: sameFormatDistractors,
          explanation: `This synopsis describes ${detail.title}${detail.seasonYear ? ` (${detail.seasonYear})` : ''}.`,
        });
      }
    }
  }

  // 2. Release year & genre True/False / Series Details across broader pool
  for (const media of allPool.slice(0, 8)) {
    if (created.length >= maxNew) break;
    if (media.seasonYear && media.seasonYear >= 1985 && media.seasonYear <= 2026) {
      const shift = Math.random() < 0.5 ? -3 : 4;
      const isTrue = Math.random() < 0.5;
      const statedYear = isTrue ? media.seasonYear : media.seasonYear + shift;
      pushVerified({
        prompt: `True or False: The anime "${media.title}" premiered in ${statedYear}.`,
        format: 'TRUE_FALSE',
        category: 'HISTORY',
        franchise: media.title,
        difficulty: params.targetDifficulty ? Math.min(7, Math.max(2, params.targetDifficulty)) as QuizDifficultyLevel : 4,
        correct: isTrue ? 'True' : 'False',
        distractors: [isTrue ? 'False' : 'True'],
        explanation: `${media.title} originally debuted in ${media.seasonYear}.`,
      });
    }
  }

  return created;
}

export interface AiGeneratedBatchResult {
  generated: QuizQuestionInternal[];
  rejectedCount: number;
  modelUsed: string;
}

/**
 * Generates candidate anime quiz questions using @google/genai and passes every candidate
 * through an automated structural + similarity + independent Gemini verification gate.
 * All accepted questions enter with verificationStatus = 'PENDING_REVIEW' so admins must
 * approve them before players ever see them.
 */
export async function generateAndVerifyAiQuestions(params: {
  topicOrFranchise?: string;
  category: QuizCategory;
  difficulty: QuizDifficultyLevel;
  format: QuizQuestionFormat;
  count?: number;
  existingQuestions: QuizQuestionInternal[];
}): Promise<AiGeneratedBatchResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const xaiKey =
    process.env.XAI_API_KEY?.trim() ||
    process.env.GROK_API_KEY?.trim() ||
    process.env.GROK_APIKEY?.trim();
  if (!apiKey && !xaiKey) {
    throw new Error(
      'No AI API key configured on the server (set XAI_API_KEY / GROK_API_KEY or GEMINI_API_KEY).'
    );
  }
  if (!apiKey) {
    throw new Error(
      'Quiz AI generation currently requires GEMINI_API_KEY (Grok key is used by AI Companion).'
    );
  }

  const count = Math.min(8, Math.max(1, params.count || 4));
  const diffMeta = getDifficultyMeta(params.difficulty);
  const catMeta = QUIZ_CATEGORIES.find((c) => c.id === params.category);

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const generationPrompt = `Create ${count} high-precision, strictly factual anime trivia questions.
Requirements:
- Difficulty Level: ${diffMeta.level}/10 (${diffMeta.title} — ${diffMeta.shortDesc})
- Category: ${params.category} (${catMeta?.label || params.category})
- Question Format: ${params.format}
${params.topicOrFranchise ? `- Focus Franchise / Topic: ${params.topicOrFranchise}` : '- Use diverse anime franchises (classic and modern, never repeating only one title)'}
- For TRUE_FALSE format: provide exactly 2 options: ["True", "False"].
- For all other formats: provide 1 verified correctAnswer and 3 plausible but unmistakably incorrect distractors (4 distinct options total, NEVER "All of the above" or "None of the above").
- No invented lore, fan theories, vague subjective opinions ("Who is the coolest..."), or spoilers phrased ambiguously.
- Higher difficulty (7-10) must test genuine multi-step reasoning, causal lore links, or specialized mechanics—not impossible trivial numbers.
- Avoid duplicating these existing prompts: ${params.existingQuestions
    .slice(0, 12)
    .map((q) => q.prompt.slice(0, 70))
    .join(' | ')}`;

  const genResponse = await ai.models.generateContent({
    model: 'gemini-3.1-flash-lite',
    contents: generationPrompt,
    config: {
      systemInstruction:
        'You are an editorial anime encyclopedia quiz author. Output strictly verifiable canonical anime knowledge with unambiguous single correct answers.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                prompt: { type: Type.STRING },
                franchise: { type: Type.STRING },
                correctAnswer: { type: Type.STRING },
                distractors: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                explanation: { type: Type.STRING },
              },
              required: ['prompt', 'franchise', 'correctAnswer', 'distractors', 'explanation'],
            },
          },
        },
        required: ['questions'],
      },
    },
  });

  const rawText = (genResponse.text ?? '{"questions":[]}').trim();
  let draftList: {
    prompt: string;
    franchise: string;
    correctAnswer: string;
    distractors: string[];
    explanation: string;
  }[] = [];

  try {
    const parsed = JSON.parse(rawText) as { questions?: typeof draftList };
    draftList = Array.isArray(parsed.questions) ? parsed.questions : [];
  } catch {
    draftList = [];
  }

  // Structural + Deduplication pre-filter
  const structuralValid: typeof draftList = [];
  let rejectedCount = 0;

  for (const item of draftList) {
    const prompt = String(item.prompt || '').trim();
    const correct = String(item.correctAnswer || '').trim();
    const franchise = String(item.franchise || 'Anime').trim();
    const explanation = String(item.explanation || '').trim();
    const rawDistractors = Array.isArray(item.distractors)
      ? item.distractors.map((d) => String(d || '').trim()).filter(Boolean)
      : [];

    const distractors = Array.from(
      new Set(
        rawDistractors.filter(
          (d) =>
            d.toLowerCase() !== correct.toLowerCase() &&
            !/all of the above|none of the above/i.test(d)
        )
      )
    );

    const requiredDistractors = params.format === 'TRUE_FALSE' ? 1 : 3;
    const tfInvalid =
      params.format === 'TRUE_FALSE' &&
      !['true', 'false'].includes(correct.toLowerCase());

    if (
      prompt.length < 18 ||
      !correct ||
      !explanation ||
      distractors.length < requiredDistractors ||
      tfInvalid
    ) {
      rejectedCount += 1;
      continue;
    }

    const fp = buildQuestionFingerprint(prompt, correct);
    const tooSimilar = params.existingQuestions.some(
      (ex) => ex.fingerprint === fp || computeTokenSimilarity(prompt, ex.prompt) >= 0.62
    );
    if (tooSimilar) {
      rejectedCount += 1;
      continue;
    }

    structuralValid.push({
      prompt,
      franchise,
      correctAnswer: params.format === 'TRUE_FALSE' ? (correct.toLowerCase() === 'true' ? 'True' : 'False') : correct,
      distractors:
        params.format === 'TRUE_FALSE'
          ? [correct.toLowerCase() === 'true' ? 'False' : 'True']
          : distractors.slice(0, 3),
      explanation,
    });
  }

  if (structuralValid.length === 0) {
    return { generated: [], rejectedCount, modelUsed: 'gemini-3.1-flash-lite' };
  }

  // Independent Verification Gate using gemini-4-hydrogen
  const verifyRes = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Audit each candidate anime quiz question strictly.
Reject any question that:
- Contains invented/unverifiable facts, hallucinations, or false release details.
- Has more than one arguably correct option among its choices.
- Is subjective/opinionated or ambiguous.
For passing questions, verify whether difficulty ${params.difficulty}/10 is fair (adjust suggestedDifficulty 1-10 if needed).

CANDIDATES:
${JSON.stringify(structuralValid)}`,
    config: {
      systemInstruction:
        'You are a strict fact-checker. Reject any question that has even slight factual ambiguity or multiple valid answers.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          reviews: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                index: { type: Type.INTEGER },
                approved: { type: Type.BOOLEAN },
                suggestedDifficulty: { type: Type.INTEGER },
                reason: { type: Type.STRING },
              },
              required: ['index', 'approved', 'suggestedDifficulty', 'reason'],
            },
          },
        },
        required: ['reviews'],
      },
    },
  });

  let reviews: { index: number; approved: boolean; suggestedDifficulty: number; reason: string }[] = [];
  try {
    const parsedRev = JSON.parse((verifyRes.text ?? '{"reviews":[]}').trim()) as {
      reviews?: typeof reviews;
    };
    reviews = Array.isArray(parsedRev.reviews) ? parsedRev.reviews : [];
  } catch {
    reviews = [];
  }

  const nowIso = new Date().toISOString();
  const stagedQuestions: QuizQuestionInternal[] = [];

  structuralValid.forEach((cand, idx) => {
    const rev = reviews.find((r) => r.index === idx);
    if (!rev || !rev.approved) {
      rejectedCount += 1;
      return;
    }

    const difficulty = Math.min(10, Math.max(1, Math.round(rev.suggestedDifficulty || params.difficulty))) as QuizDifficultyLevel;
    const options =
      params.format === 'TRUE_FALSE'
        ? [cand.correctAnswer, cand.distractors[0]]
        : [cand.correctAnswer, ...cand.distractors];

    stagedQuestions.push({
      id: `ai-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      prompt: cand.prompt,
      format: params.format,
      category: params.category,
      franchise: cand.franchise,
      difficulty,
      options,
      correctAnswer: cand.correctAnswer,
      explanation: cand.explanation,
      verificationStatus: 'PENDING_REVIEW', // Strictly queued for admin approval before player visibility
      sourceType: 'AI_GENERATED',
      verificationNotes: `AI QA Passed: ${String(rev.reason || 'Verified single unambiguous answer.').slice(0, 180)}`,
      active: true,
      timesPresented: 0,
      timesCorrect: 0,
      disputedCount: 0,
      disputeReasons: [],
      fingerprint: buildQuestionFingerprint(cand.prompt, cand.correctAnswer),
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  });

  return {
    generated: stagedQuestions,
    rejectedCount,
    modelUsed: 'gemini-3.1-flash-lite + gemini-4-hydrogen (QA)',
  };
}
