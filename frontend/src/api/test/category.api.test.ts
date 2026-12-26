/** @format */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CategoryRecommendationRequest } from "../../types/category-recommendation.type";

const { axiosPost } = vi.hoisted(() => ({
  axiosPost: vi.fn(),
}));

vi.mock("../../utils/core/axios-instance", () => ({
  default: {
    post: axiosPost,
  },
}));

import { recommendCategories } from "../category.api";

const draft: CategoryRecommendationRequest = {
  title: "Understanding modern web development",
  content: [
    {
      type: "paragraph",
      text: "Modern web development involves several technologies.",
    },
  ],
};

describe("recommendCategories API", () => {
  beforeEach(() => {
    axiosPost.mockReset();
  });

  it("posts only the draft title and content and returns recommendations", async () => {
    const recommendations = [
      { categoryId: "category-1", name: "Technology", score: 0.78 },
    ];
    axiosPost.mockResolvedValue({
      data: { status: "success", data: { recommendations } },
    });

    await expect(recommendCategories(draft)).resolves.toEqual(recommendations);

    expect(axiosPost).toHaveBeenCalledTimes(1);
    expect(axiosPost).toHaveBeenCalledWith(
      "/category/recommend",
      { title: draft.title, content: draft.content },
      { timeout: 30_000 },
    );

    const requestBody = axiosPost.mock.calls[0]?.[1];
    expect(requestBody).not.toHaveProperty("blogId");
    expect(requestBody).not.toHaveProperty("id");
  });

  it("propagates API errors", async () => {
    const error = new Error("Recommendation request failed");
    axiosPost.mockRejectedValue(error);

    await expect(recommendCategories(draft)).rejects.toBe(error);
  });
});
