/** @format */

import { Types } from "mongoose";
import { CategoryModel } from "../../api/models/category.model";
import {
  categoryEmbeddingCache,
  createCategoryWithEmbedding,
  deleteCategoryWithEmbedding,
  initializeCategoryEmbeddingCache,
  updateCategoryWithEmbedding,
} from "../../api/services/category/category-embedding.service";
import { embedCategoryTexts } from "../../api/services/category/category-embedding.runtime";

jest.mock("../../api/services/category/category-embedding.runtime", () => ({
  embedCategoryTexts: jest.fn(),
}));

const makeVector = (value: number) => Array(384).fill(value);

const createQuery = <T>(result: T) => ({
  select: jest.fn().mockReturnThis(),
  lean: jest.fn().mockReturnThis(),
  exec: jest.fn().mockResolvedValue(result),
});

describe("category embedding service", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    categoryEmbeddingCache.clear();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("loads existing categories in one batch and maps vectors by id", async () => {
    const firstId = new Types.ObjectId();
    const secondId = new Types.ObjectId();
    const firstVector = makeVector(1);
    const secondVector = makeVector(2);
    const categories = [
      { _id: firstId, name: "First" },
      { _id: secondId, name: "Second" },
    ];
    const query = createQuery(categories);
    jest.spyOn(CategoryModel, "find").mockReturnValue(query as never);
    (embedCategoryTexts as jest.Mock).mockResolvedValue([
      firstVector,
      secondVector,
    ]);

    await Promise.all([
      initializeCategoryEmbeddingCache(),
      initializeCategoryEmbeddingCache(),
    ]);

    expect(embedCategoryTexts).toHaveBeenCalledTimes(1);
    expect(embedCategoryTexts).toHaveBeenCalledWith(["First", "Second"]);
    expect(categoryEmbeddingCache.get(firstId.toString())).toBe(firstVector);
    expect(categoryEmbeddingCache.get(secondId.toString())).toBe(secondVector);
  });

  it("does not cache a category if its database creation fails", async () => {
    const vector = makeVector(3);
    (embedCategoryTexts as jest.Mock).mockResolvedValue([vector]);
    jest
      .spyOn(CategoryModel, "create")
      .mockRejectedValue(new Error("database create failed"));

    await expect(
      createCategoryWithEmbedding({ name: "New", slug: "new" }),
    ).rejects.toThrow("database create failed");

    expect(categoryEmbeddingCache.size).toBe(0);
  });

  it("caches a new category only after a successful database creation", async () => {
    const id = new Types.ObjectId();
    const vector = makeVector(4);
    const created = { _id: id, name: "New", slug: "new" };
    (embedCategoryTexts as jest.Mock).mockResolvedValue([vector]);
    jest.spyOn(CategoryModel, "create").mockImplementation(async () => {
      expect(categoryEmbeddingCache.has(id.toString())).toBe(false);
      return created as never;
    });

    await createCategoryWithEmbedding({ name: "New", slug: "new" });

    expect(categoryEmbeddingCache.get(id.toString())).toBe(vector);
  });

  it("updates a renamed category's cache after the database update", async () => {
    const id = new Types.ObjectId();
    const oldVector = makeVector(5);
    const newVector = makeVector(6);
    categoryEmbeddingCache.set(id.toString(), oldVector);
    (embedCategoryTexts as jest.Mock).mockResolvedValue([newVector]);
    jest
      .spyOn(CategoryModel, "findById")
      .mockReturnValue(createQuery({ _id: id, name: "Old" }) as never);
    jest
      .spyOn(CategoryModel, "findByIdAndUpdate")
      .mockReturnValue(
        createQuery({ _id: id, name: "New", slug: "new" }) as never,
      );

    await updateCategoryWithEmbedding(id.toString(), {
      name: "New",
      slug: "new",
    });

    expect(embedCategoryTexts).toHaveBeenCalledWith(["New"]);
    expect(categoryEmbeddingCache.get(id.toString())).toBe(newVector);
  });

  it("preserves the old cache entry if a category update fails", async () => {
    const id = new Types.ObjectId();
    const oldVector = makeVector(7);
    categoryEmbeddingCache.set(id.toString(), oldVector);
    (embedCategoryTexts as jest.Mock).mockResolvedValue([makeVector(8)]);
    jest
      .spyOn(CategoryModel, "findById")
      .mockReturnValue(createQuery({ _id: id, name: "Old" }) as never);
    jest
      .spyOn(CategoryModel, "findByIdAndUpdate")
      .mockReturnValue(
        createQuery(Promise.reject(new Error("database update failed"))) as never,
      );

    await expect(
      updateCategoryWithEmbedding(id.toString(), { name: "New" }),
    ).rejects.toThrow("database update failed");

    expect(categoryEmbeddingCache.get(id.toString())).toBe(oldVector);
  });

  it("serializes concurrent updates for the same category", async () => {
    const id = new Types.ObjectId();
    const firstVector = makeVector(9);
    const secondVector = makeVector(10);
    let currentName = "Initial";
    (embedCategoryTexts as jest.Mock).mockImplementation(async ([name]) => [
      name === "First" ? firstVector : secondVector,
    ]);
    jest.spyOn(CategoryModel, "findById").mockImplementation(
      () => createQuery({ _id: id, name: currentName }) as never,
    );
    jest.spyOn(CategoryModel, "findByIdAndUpdate").mockImplementation(
      (_id, updates) => {
        currentName = updates.name;
        return createQuery({ _id: id, ...updates }) as never;
      },
    );

    await Promise.all([
      updateCategoryWithEmbedding(id.toString(), { name: "First" }),
      updateCategoryWithEmbedding(id.toString(), { name: "Second" }),
    ]);

    expect(embedCategoryTexts).toHaveBeenNthCalledWith(1, ["First"]);
    expect(embedCategoryTexts).toHaveBeenNthCalledWith(2, ["Second"]);
    expect(categoryEmbeddingCache.get(id.toString())).toBe(secondVector);
  });

  it("removes an entry only after a successful category deletion", async () => {
    const id = new Types.ObjectId();
    const vector = makeVector(11);
    categoryEmbeddingCache.set(id.toString(), vector);
    jest
      .spyOn(CategoryModel, "findByIdAndDelete")
      .mockReturnValue(createQuery({ _id: id }) as never);

    await deleteCategoryWithEmbedding(id.toString());

    expect(categoryEmbeddingCache.has(id.toString())).toBe(false);
  });

  it("preserves the cache entry if a category deletion fails", async () => {
    const id = new Types.ObjectId();
    const vector = makeVector(12);
    categoryEmbeddingCache.set(id.toString(), vector);
    jest
      .spyOn(CategoryModel, "findByIdAndDelete")
      .mockReturnValue(
        createQuery(Promise.reject(new Error("database delete failed"))) as never,
      );

    await expect(
      deleteCategoryWithEmbedding(id.toString()),
    ).rejects.toThrow("database delete failed");

    expect(categoryEmbeddingCache.get(id.toString())).toBe(vector);
  });
});
