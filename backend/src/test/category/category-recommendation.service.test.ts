/** @format */

import { Types } from "mongoose";
import { CategoryModel } from "../../api/models/category.model";
import { generateBlogEmbedding } from "../../api/services/blog/blog-embedding.service";
import {
  categoryEmbeddingCache,
} from "../../api/services/category/category-embedding.service";
import {
  cosineSimilarity,
} from "../../api/services/category/cosine-similarity";
import {
  recommendCategoriesForBlog,
  recommendCategoriesForEmbedding,
} from "../../api/services/category/category-recommendation.service";

jest.mock("../../api/services/blog/blog-embedding.service", () => ({
  generateBlogEmbedding: jest.fn(),
}));

const makeVector = (...values: number[]) => {
  const vector = Array<number>(384).fill(0);
  values.forEach((value, index) => {
    vector[index] = value;
  });
  return vector;
};

const createQuery = (result: unknown) => ({
  select: jest.fn().mockReturnThis(),
  lean: jest.fn().mockReturnThis(),
  exec: jest.fn().mockResolvedValue(result),
});

describe("cosine similarity", () => {
  it("returns 1 for identical vectors", () => {
    expect(cosineSimilarity(makeVector(1, 2), makeVector(1, 2))).toBeCloseTo(
      1,
    );
  });

  it("returns -1 for opposite vectors", () => {
    expect(cosineSimilarity(makeVector(1, 0), makeVector(-1, 0))).toBeCloseTo(
      -1,
    );
  });

  it("returns 0 for orthogonal vectors", () => {
    expect(cosineSimilarity(makeVector(1, 0), makeVector(0, 1))).toBe(0);
  });

  it("rejects vectors with different or unsupported dimensions", () => {
    expect(() => cosineSimilarity(makeVector(1), Array(383).fill(1))).toThrow(
      "exactly 384 dimensions",
    );
    expect(() => cosineSimilarity([], makeVector(1))).toThrow(
      "must not be empty",
    );
  });

  it("returns zero for zero-magnitude vectors", () => {
    expect(cosineSimilarity(makeVector(), makeVector(1))).toBe(0);
    expect(cosineSimilarity(makeVector(1), makeVector())).toBe(0);
  });

  it("rejects non-finite values", () => {
    expect(() => cosineSimilarity(makeVector(Number.NaN), makeVector(1))).toThrow(
      "finite values",
    );
    expect(() =>
      cosineSimilarity(makeVector(Number.POSITIVE_INFINITY), makeVector(1)),
    ).toThrow("finite values");
  });

  it("does not mutate input vectors", () => {
    const left = makeVector(3, 4);
    const right = makeVector(5, 6);
    const originalLeft = [...left];
    const originalRight = [...right];

    cosineSimilarity(left, right);

    expect(left).toEqual(originalLeft);
    expect(right).toEqual(originalRight);
  });
});

describe("category recommendations", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    categoryEmbeddingCache.clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("ranks by cosine similarity and returns only the requested top N", async () => {
    const orthogonal = { _id: new Types.ObjectId(), name: "Orthogonal" };
    const bestMatch = { _id: new Types.ObjectId(), name: "Best match" };
    const opposite = { _id: new Types.ObjectId(), name: "Opposite" };
    const categories = [orthogonal, bestMatch, opposite];
    const query = createQuery(categories);
    jest.spyOn(CategoryModel, "find").mockReturnValue(query as never);
    categoryEmbeddingCache.set(
      orthogonal._id.toString(),
      makeVector(0, 1),
    );
    categoryEmbeddingCache.set(
      bestMatch._id.toString(),
      makeVector(1, 0.1),
    );
    categoryEmbeddingCache.set(
      opposite._id.toString(),
      makeVector(-1, 0),
    );

    const recommendations = await recommendCategoriesForEmbedding(
      makeVector(1, 0),
      2,
    );

    expect(recommendations.map(({ name }) => name)).toEqual([
      "Best match",
      "Orthogonal",
    ]);
    expect(recommendations[0]).toMatchObject({
      categoryId: bestMatch._id.toString(),
      name: "Best match",
    });
    expect(recommendations[0]?.similarity).toBeCloseTo(
      1 / Math.sqrt(1.01),
    );
  });

  it("uses the default recommendation count", async () => {
    const categories = Array.from({ length: 6 }, (_, index) => ({
      _id: new Types.ObjectId(),
      name: `Category ${index}`,
    }));
    jest
      .spyOn(CategoryModel, "find")
      .mockReturnValue(createQuery(categories) as never);
    categories.forEach((category) => {
      categoryEmbeddingCache.set(category._id.toString(), makeVector(1));
    });

    const recommendations =
      await recommendCategoriesForEmbedding(makeVector(1));

    expect(recommendations).toHaveLength(5);
  });

  it("orders tied scores by category name and then ID", async () => {
    const sameSecond = {
      _id: new Types.ObjectId("000000000000000000000002"),
      name: "Same",
    };
    const sameFirst = {
      _id: new Types.ObjectId("000000000000000000000001"),
      name: "Same",
    };
    const alpha = { _id: new Types.ObjectId(), name: "Alpha" };
    const categories = [sameSecond, sameFirst, alpha];
    jest
      .spyOn(CategoryModel, "find")
      .mockReturnValue(createQuery(categories) as never);
    categories.forEach((category) => {
      categoryEmbeddingCache.set(category._id.toString(), makeVector(1));
    });

    const recommendations =
      await recommendCategoriesForEmbedding(makeVector(1));

    expect(recommendations.map(({ name, categoryId }) => [name, categoryId]))
      .toEqual([
        ["Alpha", alpha._id.toString()],
        ["Same", "000000000000000000000001"],
        ["Same", "000000000000000000000002"],
      ]);
  });

  it("returns an empty list without querying categories when the cache is empty", async () => {
    const findSpy = jest.spyOn(CategoryModel, "find");

    await expect(
      recommendCategoriesForEmbedding(makeVector(1)),
    ).resolves.toEqual([]);

    expect(findSpy).not.toHaveBeenCalled();
  });

  it("rejects invalid article embeddings before accessing categories", async () => {
    const findSpy = jest.spyOn(CategoryModel, "find");

    await expect(
      recommendCategoriesForEmbedding(Array(383).fill(1)),
    ).rejects.toThrow("exactly 384 dimensions");
    await expect(
      recommendCategoriesForEmbedding(makeVector(Number.NaN)),
    ).rejects.toThrow("finite values");
    await expect(recommendCategoriesForEmbedding([])).rejects.toThrow(
      "must not be empty",
    );

    expect(findSpy).not.toHaveBeenCalled();
  });

  it("generates an article embedding from a blog draft before recommending", async () => {
    const category = { _id: new Types.ObjectId(), name: "Careers" };
    jest
      .spyOn(CategoryModel, "find")
      .mockReturnValue(createQuery([category]) as never);
    categoryEmbeddingCache.set(category._id.toString(), makeVector(1));
    (generateBlogEmbedding as jest.Mock).mockResolvedValue(makeVector(1));
    const blog = { title: "Draft", content: [] };

    const recommendations = await recommendCategoriesForBlog(blog);

    expect(generateBlogEmbedding).toHaveBeenCalledWith(blog);
    expect(recommendations[0]).toMatchObject({
      categoryId: category._id.toString(),
      name: "Careers",
      similarity: 1,
    });
  });
});
