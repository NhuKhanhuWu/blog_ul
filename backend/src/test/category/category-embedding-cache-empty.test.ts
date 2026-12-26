/** @format */

import { CategoryModel } from "../../api/models/category.model";
import { categoryEmbeddingCache, initializeCategoryEmbeddingCache } from "../../api/services/category/category-embedding.service";
import { embedCategoryTexts } from "../../api/services/category/category-embedding.runtime";

jest.mock("../../api/services/category/category-embedding.runtime", () => ({
  embedCategoryTexts: jest.fn(),
}));

describe("initializeCategoryEmbeddingCache with no categories", () => {
  it("clears the cache without loading or running the model", async () => {
    categoryEmbeddingCache.set("stale-id", [1, 2, 3]);

    const query = {
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue([]),
    };
    jest.spyOn(CategoryModel, "find").mockReturnValue(query as never);

    await initializeCategoryEmbeddingCache();

    expect(categoryEmbeddingCache.size).toBe(0);
    expect(embedCategoryTexts).not.toHaveBeenCalled();
  });
});
