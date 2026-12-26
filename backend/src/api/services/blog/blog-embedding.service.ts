/** @format */

import { embedTexts } from "../category/category-embedding.runtime";
import { chunkBlogText, type BlogTextChunk } from "../../utils/blog/chunk-blog-text";
import { extractBlogText } from "../../utils/blog/extract-blog-text";

const INFERENCE_BATCH_SIZE = 16;
const EMBEDDING_DIMENSIONS = 384;

export function aggregateBlogChunkEmbeddings(
  chunks: BlogTextChunk[],
  embeddings: number[][],
): number[] {
  if (chunks.length === 0 || chunks.length !== embeddings.length) {
    throw new Error("Blog chunks and embeddings must have matching entries");
  }

  const aggregate = Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  let totalWeight = 0;

  chunks.forEach((chunk, index) => {
    const embedding = embeddings[index];
    if (
      !embedding ||
      embedding.length !== EMBEDDING_DIMENSIONS ||
      !embedding.every(Number.isFinite)
    ) {
      throw new Error(
        `Invalid blog chunk embedding at index ${index}; expected ${EMBEDDING_DIMENSIONS} finite values`,
      );
    }

    const weight = chunk.contentTokenCount - chunk.overlappingTokenCount;
    if (weight <= 0) {
      throw new Error(`Blog chunk ${index} has no unique content tokens`);
    }

    embedding.forEach((value, dimension) => {
      aggregate[dimension] = (aggregate[dimension] ?? 0) + value * weight;
    });
    totalWeight += weight;
  });

  if (totalWeight === 0) {
    throw new Error("Blog embedding has no unique content tokens");
  }

  const weightedMean = aggregate.map((value) => value / totalWeight);
  const norm = Math.sqrt(
    weightedMean.reduce((sum, value) => sum + value ** 2, 0),
  );
  if (!Number.isFinite(norm) || norm === 0) {
    throw new Error("Blog embedding cannot be normalized");
  }

  return weightedMean.map((value) => value / norm);
}

export async function generateBlogEmbedding(blog: unknown): Promise<number[]> {
  const text = extractBlogText(blog);
  const chunks = await chunkBlogText(text);
  const chunkEmbeddings: number[][] = [];

  for (let offset = 0; offset < chunks.length; offset += INFERENCE_BATCH_SIZE) {
    const batch = chunks.slice(offset, offset + INFERENCE_BATCH_SIZE);
    const embeddings = await embedTexts(batch.map((chunk) => chunk.text));
    if (embeddings.length !== batch.length) {
      throw new Error("Embedding runtime returned an incomplete chunk batch");
    }
    chunkEmbeddings.push(...embeddings);
  }

  return aggregateBlogChunkEmbeddings(chunks, chunkEmbeddings);
}
