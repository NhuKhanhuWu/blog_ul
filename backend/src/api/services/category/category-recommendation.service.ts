/** @format */

import { CategoryModel } from "../../models/category.model";
import { generateBlogEmbedding } from "../blog/blog-embedding.service";
import { categoryEmbeddingCache } from "./category-embedding.service";
import {
  cosineSimilarity,
  validateCategoryEmbeddingVector,
} from "./cosine-similarity";

export const DEFAULT_CATEGORY_RECOMMENDATION_COUNT = 5;

export interface CategoryRecommendation {
  categoryId: string;
  name: string;
  similarity: number;
}

function validateRecommendationCount(count: number): void {
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new Error("Recommendation count must be a non-negative integer");
  }
}

function compareText(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

export async function recommendCategoriesForEmbedding(
  articleEmbedding: number[],
  maxRecommendations = DEFAULT_CATEGORY_RECOMMENDATION_COUNT,
): Promise<CategoryRecommendation[]> {
  validateRecommendationCount(maxRecommendations);
  validateCategoryEmbeddingVector(articleEmbedding, "Article embedding");

  if (maxRecommendations === 0 || categoryEmbeddingCache.size === 0) {
    return [];
  }

  const categories = await CategoryModel.find()
    .select({ _id: 1, name: 1 })
    .lean()
    .exec();

  const recommendations: CategoryRecommendation[] = [];
  for (const category of categories) {
    const categoryId = category._id.toString();
    const categoryEmbedding = categoryEmbeddingCache.get(categoryId);
    if (categoryEmbedding === undefined) {
      continue;
    }

    recommendations.push({
      categoryId,
      name: category.name,
      similarity: cosineSimilarity(articleEmbedding, categoryEmbedding),
    });
  }

  recommendations.sort(
    (left, right) =>
      right.similarity - left.similarity ||
      compareText(left.name, right.name) ||
      compareText(left.categoryId, right.categoryId),
  );

  return recommendations.slice(0, maxRecommendations);
}

export async function recommendCategoriesForBlog(
  blog: unknown,
  maxRecommendations = DEFAULT_CATEGORY_RECOMMENDATION_COUNT,
): Promise<CategoryRecommendation[]> {
  validateRecommendationCount(maxRecommendations);
  const articleEmbedding = await generateBlogEmbedding(blog);
  return recommendCategoriesForEmbedding(
    articleEmbedding,
    maxRecommendations,
  );
}
