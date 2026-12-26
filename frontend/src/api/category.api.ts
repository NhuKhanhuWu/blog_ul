/** @format */

import { ICategoriesResponse } from "../types/category.type";
import {
  CategoryRecommendation,
  CategoryRecommendationRequest,
  CategoryRecommendationResponse,
} from "../types/category-recommendation.type";
import axiosInstance from "../utils/core/axios-instance";

export async function getCategories(
  page: number,
  signal?: AbortSignal,
  categoryName?: string,
): Promise<ICategoriesResponse> {
  const checkedQuery = `?page=${page || 0}&name=${categoryName || ""}`;

  const response = await axiosInstance.get(`/category${checkedQuery}`, {
    signal,
  });

  return response.data;
}

export async function recommendCategories(
  draft: CategoryRecommendationRequest,
): Promise<CategoryRecommendation[]> {
  const response = await axiosInstance.post<CategoryRecommendationResponse>(
    "/category/recommend",
    draft,
    { timeout: 30_000 },
  );

  return response.data.data.recommendations;
}
