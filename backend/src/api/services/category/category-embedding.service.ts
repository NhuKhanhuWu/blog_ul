/** @format */

import { CategoryModel } from "../../models/category.model";
import { Category } from "../../types/category.type";
import { embedCategoryTexts } from "./category-embedding.runtime";

export const categoryEmbeddingCache = new Map<string, number[]>();

export type NewCategory = Pick<Category, "name" | "slug"> &
  Partial<Pick<Category, "blogCount">>;
export type CategoryUpdates = Partial<
  Pick<Category, "name" | "slug" | "blogCount">
>;

let cacheInitializationPromise: Promise<void> | undefined;
const categoryWriteQueues = new Map<string, Promise<void>>();

function getCategoryId(id: { toString(): string } | string): string {
  return typeof id === "string" ? id : id.toString();
}

async function withCategoryWriteLock<T>(
  categoryId: string,
  operation: () => Promise<T>,
): Promise<T> {
  const previous = categoryWriteQueues.get(categoryId) ?? Promise.resolve();
  let releaseLock = () => {};
  const current = new Promise<void>((resolve) => {
    releaseLock = resolve;
  });
  categoryWriteQueues.set(categoryId, current);

  await previous;
  try {
    return await operation();
  } finally {
    releaseLock();
    if (categoryWriteQueues.get(categoryId) === current) {
      categoryWriteQueues.delete(categoryId);
    }
  }
}

async function initializeCache(): Promise<void> {
  const categories = await CategoryModel.find()
    .select({ _id: 1, name: 1 })
    .lean()
    .exec();

  if (categories.length === 0) {
    categoryEmbeddingCache.clear();
    return;
  }

  const vectors = await embedCategoryTexts(
    categories.map((category) => category.name),
  );

  const replacement = new Map<string, number[]>();
  categories.forEach((category, index) => {
    const vector = vectors[index];
    if (!vector) {
      throw new Error(
        `Missing category embedding for category ${category._id.toString()}`,
      );
    }

    replacement.set(category._id.toString(), vector);
  });

  categoryEmbeddingCache.clear();
  replacement.forEach((vector, id) => categoryEmbeddingCache.set(id, vector));
}

export function initializeCategoryEmbeddingCache(): Promise<void> {
  if (!cacheInitializationPromise) {
    cacheInitializationPromise = initializeCache().catch((error: unknown) => {
      cacheInitializationPromise = undefined;
      throw error;
    });
  }

  return cacheInitializationPromise;
}

async function waitForCacheInitialization(): Promise<void> {
  if (cacheInitializationPromise) {
    await cacheInitializationPromise;
  }
}

export async function createCategoryWithEmbedding(
  categoryData: NewCategory,
) {
  await waitForCacheInitialization();

  const [vector] = await embedCategoryTexts([categoryData.name]);
  if (!vector) {
    throw new Error("Category embedding was not generated");
  }

  const category = await CategoryModel.create(categoryData);
  categoryEmbeddingCache.set(getCategoryId(category._id), vector);

  return category;
}

export async function updateCategoryWithEmbedding(
  categoryId: string,
  updates: CategoryUpdates,
) {
  await waitForCacheInitialization();

  return withCategoryWriteLock(categoryId, async () => {
    let updatedVector: number[] | undefined;

    if (updates.name !== undefined) {
      const current = await CategoryModel.findById(categoryId)
        .select({ _id: 1, name: 1 })
        .lean()
        .exec();

      if (!current) return null;

      if (current.name !== updates.name) {
        [updatedVector] = await embedCategoryTexts([updates.name]);
        if (!updatedVector) {
          throw new Error("Updated category embedding was not generated");
        }
      }
    }

    const category = await CategoryModel.findByIdAndUpdate(
      categoryId,
      updates,
      { new: true, runValidators: true },
    ).exec();

    if (!category) {
      categoryEmbeddingCache.delete(categoryId);
    } else if (updatedVector) {
      categoryEmbeddingCache.set(getCategoryId(category._id), updatedVector);
    }

    return category;
  });
}

export async function deleteCategoryWithEmbedding(categoryId: string) {
  await waitForCacheInitialization();

  return withCategoryWriteLock(categoryId, async () => {
    const category = await CategoryModel.findByIdAndDelete(categoryId).exec();

    categoryEmbeddingCache.delete(categoryId);

    return category;
  });
}
