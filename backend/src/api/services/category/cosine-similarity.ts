/** @format */

const EMBEDDING_DIMENSIONS = 384;

function validateEmbeddingVector(vector: number[], label: string): void {
  if (!Array.isArray(vector) || vector.length === 0) {
    throw new Error(`${label} must not be empty`);
  }

  if (vector.length !== EMBEDDING_DIMENSIONS) {
    throw new Error(
      `${label} must contain exactly ${EMBEDDING_DIMENSIONS} dimensions`,
    );
  }

  if (!vector.every(Number.isFinite)) {
    throw new Error(`${label} must contain only finite values`);
  }
}

export function validateCategoryEmbeddingVector(
  vector: number[],
  label: string,
): void {
  validateEmbeddingVector(vector, label);
}

export function cosineSimilarity(
  left: number[],
  right: number[],
): number {
  validateEmbeddingVector(left, "First embedding");
  validateEmbeddingVector(right, "Second embedding");

  const leftScale = Math.max(...left.map(Math.abs));
  const rightScale = Math.max(...right.map(Math.abs));
  if (leftScale === 0 || rightScale === 0) {
    return 0;
  }

  let dotProduct = 0;
  let leftMagnitudeSquared = 0;
  let rightMagnitudeSquared = 0;

  for (let index = 0; index < EMBEDDING_DIMENSIONS; index++) {
    const leftValue = left[index]! / leftScale;
    const rightValue = right[index]! / rightScale;
    dotProduct += leftValue * rightValue;
    leftMagnitudeSquared += leftValue ** 2;
    rightMagnitudeSquared += rightValue ** 2;
  }

  return (
    dotProduct /
    Math.sqrt(leftMagnitudeSquared * rightMagnitudeSquared)
  );
}
