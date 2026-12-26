/** @format */

import {
  decodeTokenIds,
  tokenizeText,
} from "../../services/category/category-embedding.runtime";

export const BLOG_MODEL_MAX_TOKENS = 128;
const OVERLAP_TOKENS = 16;

export interface BlogTextChunk {
  text: string;
  tokenCount: number;
  contentTokenCount: number;
  overlappingTokenCount: number;
}

const IntlWithSentenceSegmenter = Intl as typeof Intl & {
  Segmenter: new (
    locales?: string | string[],
    options?: { granularity: "sentence" },
  ) => {
    segment(input: string): Iterable<{ segment: string }>;
  };
};

function splitSentences(text: string): string[] {
  const segmenter = new IntlWithSentenceSegmenter.Segmenter(undefined, {
    granularity: "sentence",
  });

  return Array.from(segmenter.segment(text), ({ segment }) => segment.trim())
    .filter(Boolean);
}

function countSharedPrefix(
  tokens: number[],
  expectedPrefix: number[],
): number {
  let count = 0;
  while (
    count < tokens.length &&
    count < expectedPrefix.length &&
    tokens[count] === expectedPrefix[count]
  ) {
    count++;
  }
  return count;
}

async function createChunk(
  text: string,
  expectedOverlapTokens: number[],
): Promise<BlogTextChunk> {
  const contentTokens = await tokenizeText(text, false);
  const allTokens = await tokenizeText(text, true);

  if (allTokens.length > BLOG_MODEL_MAX_TOKENS) {
    throw new Error(
      `Blog text chunk exceeds the ${BLOG_MODEL_MAX_TOKENS}-token model limit`,
    );
  }

  const overlappingTokenCount = countSharedPrefix(
    contentTokens,
    expectedOverlapTokens,
  );

  return {
    text,
    tokenCount: allTokens.length,
    contentTokenCount: contentTokens.length,
    overlappingTokenCount,
  };
}

async function splitLongSentence(
  sentence: string,
  maxContentTokens: number,
): Promise<BlogTextChunk[]> {
  const sentenceTokens = await tokenizeText(sentence, false);
  const chunks: BlogTextChunk[] = [];
  let overlapText = "";
  let overlapTokenIds: number[] = [];
  let start = 0;

  while (start < sentenceTokens.length) {
    const contentBudget = Math.max(
      1,
      maxContentTokens - overlapTokenIds.length,
    );
    let end = Math.min(start + contentBudget, sentenceTokens.length);
    let chunk: BlogTextChunk | undefined;

    while (end > start) {
      const body = await decodeTokenIds(sentenceTokens.slice(start, end));
      const candidate = [overlapText, body].filter(Boolean).join("\n");
      const contentTokens = await tokenizeText(candidate, false);
      const allTokens = await tokenizeText(candidate, true);

      if (allTokens.length <= BLOG_MODEL_MAX_TOKENS) {
        chunk = {
          text: candidate,
          tokenCount: allTokens.length,
          contentTokenCount: contentTokens.length,
          overlappingTokenCount: countSharedPrefix(
            contentTokens,
            overlapTokenIds,
          ),
        };
        break;
      }

      end--;
    }

    if (!chunk || end <= start || chunk.contentTokenCount === 0) {
      throw new Error("Unable to split an overlong sentence into safe chunks");
    }

    chunks.push(chunk);
    start = end;
    if (start < sentenceTokens.length) {
      const overlap = await getChunkOverlap(chunk);
      overlapText = overlap.text;
      overlapTokenIds = overlap.tokenIds;
    }
  }

  return chunks;
}

async function getChunkOverlap(
  previousChunk: BlogTextChunk,
  nextSentence?: string,
): Promise<{ text: string; tokenIds: number[] }> {
  let tokenIds = (await tokenizeText(previousChunk.text, false)).slice(
    -OVERLAP_TOKENS,
  );

  while (tokenIds.length > 0) {
    const text = await decodeTokenIds(tokenIds);
    const decodedTokenIds = await tokenizeText(text, false);
    const candidate = [text, nextSentence].filter(Boolean).join("\n");
    const fits =
      decodedTokenIds.length <= OVERLAP_TOKENS &&
      (!nextSentence ||
        (await tokenizeText(candidate, true)).length <= BLOG_MODEL_MAX_TOKENS);

    if (fits) {
      return { text, tokenIds: decodedTokenIds };
    }

    tokenIds = tokenIds.slice(1);
  }

  return { text: "", tokenIds: [] };
}

export async function chunkBlogText(text: string): Promise<BlogTextChunk[]> {
  if (typeof text !== "string") {
    throw new Error("Blog text must be a string");
  }

  if (!text.trim()) {
    throw new Error("Blog has no meaningful text to embed");
  }

  const specialTokenCount = (await tokenizeText("", true)).length;
  const maxContentTokens = BLOG_MODEL_MAX_TOKENS - specialTokenCount;
  if (maxContentTokens <= 0) {
    throw new Error("Tokenizer leaves no capacity for blog text");
  }

  const sentences = splitSentences(text);
  const chunks: BlogTextChunk[] = [];
  let currentSentences: string[] = [];
  let overlapText = "";
  let overlapTokenIds: number[] = [];

  const flushCurrentChunk = async () => {
    if (currentSentences.length === 0) return;

    const chunkText = [overlapText, ...currentSentences]
      .filter(Boolean)
      .join("\n");
    const chunk = await createChunk(chunkText, overlapTokenIds);
    chunks.push(chunk);
    currentSentences = [];
    overlapText = "";
    overlapTokenIds = [];
    return chunk;
  };

  for (const sentence of sentences) {
    const sentenceTokenCount = (await tokenizeText(sentence, true)).length;

    if (sentenceTokenCount > BLOG_MODEL_MAX_TOKENS) {
      await flushCurrentChunk();
      const longSentenceChunks = await splitLongSentence(
        sentence,
        maxContentTokens,
      );
      chunks.push(...longSentenceChunks);
      const lastChunk = longSentenceChunks[longSentenceChunks.length - 1];
      if (lastChunk) {
        const overlap = await getChunkOverlap(lastChunk);
        overlapText = overlap.text;
        overlapTokenIds = overlap.tokenIds;
      }
      continue;
    }

    const candidate = [
      overlapText,
      ...currentSentences,
      sentence,
    ].filter(Boolean).join("\n");
    const candidateFits =
      (await tokenizeText(candidate, true)).length <= BLOG_MODEL_MAX_TOKENS;
    if (candidateFits) {
      currentSentences.push(sentence);
      continue;
    }

    if (currentSentences.length === 0) {
      overlapText = "";
      overlapTokenIds = [];
      currentSentences.push(sentence);
      continue;
    }

    const previousChunk = await flushCurrentChunk();
    if (previousChunk) {
      const overlap = await getChunkOverlap(previousChunk, sentence);
      overlapText = overlap.text;
      overlapTokenIds = overlap.tokenIds;
    }
    currentSentences.push(sentence);
  }

  await flushCurrentChunk();

  if (chunks.length === 0) {
    throw new Error("Blog has no meaningful text to embed");
  }

  return chunks;
}
