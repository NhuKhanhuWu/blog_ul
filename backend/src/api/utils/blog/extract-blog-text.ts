/** @format */

import { contentBlockSchema } from "../../validation/blog.validation";

const TEXT_BLOCK_TYPES = new Set([
  "paragraph",
  "title",
  "section",
  "quote",
  "highlight",
]);
const IGNORED_BLOCK_TYPES = new Set(["meta", "image"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function extractBlogText(blog: unknown): string {
  if (!isRecord(blog)) {
    throw new Error("Blog embedding input must be an object");
  }

  const blogToObject = blog.toObject;
  const normalizedBlog =
    typeof blogToObject === "function" ? blogToObject.call(blog) : blog;

  if (!isRecord(normalizedBlog)) {
    throw new Error("Blog embedding input must resolve to an object");
  }

  if (!Array.isArray(normalizedBlog.content)) {
    throw new Error("Blog content must be an array of content blocks");
  }

  if (
    normalizedBlog.title !== undefined &&
    typeof normalizedBlog.title !== "string"
  ) {
    throw new Error("Blog title must be a string");
  }

  const textParts: string[] = [];
  const title =
    typeof normalizedBlog.title === "string"
      ? normalizedBlog.title.trim()
      : "";
  if (title) {
    textParts.push(title);
  }

  normalizedBlog.content.forEach((block: unknown, index: number) => {
    if (!isRecord(block) || typeof block.type !== "string") {
      throw new Error(`Blog content block at index ${index} is malformed`);
    }

    if (
      !TEXT_BLOCK_TYPES.has(block.type) &&
      !IGNORED_BLOCK_TYPES.has(block.type)
    ) {
      throw new Error(
        `Unsupported blog content block type "${block.type}" at index ${index}`,
      );
    }

    if (
      TEXT_BLOCK_TYPES.has(block.type) &&
      typeof block.text !== "string"
    ) {
      throw new Error(
        `Text is required for "${block.type}" block at index ${index}`,
      );
    }

    const blockToValidate =
      (TEXT_BLOCK_TYPES.has(block.type) ||
        block.type === "meta") &&
      block.text === ""
        ? { ...block, text: " " }
        : block;
    const parsedBlock = contentBlockSchema.safeParse(blockToValidate);
    if (!parsedBlock.success) {
      throw new Error(
        `Blog content block at index ${index} is invalid: ${parsedBlock.error.issues[0]?.message ?? "invalid block"}`,
      );
    }

    if (IGNORED_BLOCK_TYPES.has(parsedBlock.data.type)) {
      return;
    }

    const text = typeof block.text === "string" ? block.text.trim() : "";
    if (text) {
      textParts.push(text);
    }
  });

  return textParts.join("\n\n");
}
