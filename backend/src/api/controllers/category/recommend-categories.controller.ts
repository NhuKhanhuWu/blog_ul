/** @format */

import { Request, Response } from "express";
import { generateBlogEmbedding } from "../../services/blog/blog-embedding.service";
import { recommendCategoriesForEmbedding } from "../../services/category/category-recommendation.service";
import catchAsync from "../../utils/error/catch-async";

export const recommendCategories = catchAsync(
  async (req: Request, res: Response) => {
    let recommendations;

    try {
      const articleEmbedding = await generateBlogEmbedding(req.body);
      recommendations = await recommendCategoriesForEmbedding(
        articleEmbedding,
      );
    } catch (error) {
      console.error("Category recommendation request failed:", error);
      return res.status(500).json({
        status: "error",
        message: "Unable to generate category recommendations",
      });
    }

    return res.status(200).json({
      status: "success",
      data: {
        recommendations: recommendations.map(
          ({ categoryId, name, similarity }) => ({
            categoryId,
            name,
            score: similarity,
          }),
        ),
      },
    });
  },
);
