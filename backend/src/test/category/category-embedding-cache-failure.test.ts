/** @format */

import { Types } from "mongoose";
import { CategoryModel } from "../../api/models/category.model";
import {
  categoryEmbeddingCache,
  initializeCategoryEmbeddingCache,
} from "../../api/services/category/category-embedding.service";
import { embedCategoryTexts } from "../../api/services/category/category-embedding.runtime";

jest.mock("../../api/services/category/category-embedding.runtime", () => ({
  embedCategoryTexts: jest.fn(),
}));

describe("initializeCategoryEmbeddingCache after inference failure", () => {
  beforeEach(() => {
    categoryEmbeddingCache.clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("preserves the existing cache and can retry initialization", async () => {
    const id = new Types.ObjectId();
    const oldVector = Array(384).fill(1);
    const newVector = Array(384).fill(2);
    categoryEmbeddingCache.set(id.toString(), oldVector);

    const query = {
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue([{ _id: id, name: "Category" }]),
    };
    jest.spyOn(CategoryModel, "find").mockReturnValue(query as never);
    (embedCategoryTexts as jest.Mock)
      .mockRejectedValueOnce(new Error("model unavailable"))
      .mockResolvedValueOnce([newVector]);

    await expect(initializeCategoryEmbeddingCache()).rejects.toThrow(
      "model unavailable",
    );
    expect(categoryEmbeddingCache.get(id.toString())).toBe(oldVector);

    await initializeCategoryEmbeddingCache();

    expect(categoryEmbeddingCache.get(id.toString())).toBe(newVector);
    expect(embedCategoryTexts).toHaveBeenCalledTimes(2);
  });
});
