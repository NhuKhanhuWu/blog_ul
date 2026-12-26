/** @format */

import type { ContentBlock } from "./blog.type";

export interface CategoryRecommendationRequest {
  title: string;
  content: ContentBlock[];
}

export interface CategoryRecommendation {
  categoryId: string;
  name: string;
  score: number;
}

export interface CategoryRecommendationResponse {
  status: "success";
  data: {
    recommendations: CategoryRecommendation[];
  };
}
