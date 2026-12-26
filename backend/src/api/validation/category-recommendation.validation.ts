/** @format */

import { z } from "zod";
import {
  contentBlocksValidator,
  titleValidator,
} from "./blog.validation";

const recommendationTitleValidator = titleValidator.refine(
  (title) => title.trim().length > 0,
  "Title cannot be empty",
);

export const categoryRecommendationSchema = z.object({
  body: z
    .object({
      title: recommendationTitleValidator,
      content: contentBlocksValidator,
    })
    .strict()
    .superRefine((draft, ctx) => {
      const hasMeaningfulContent = draft.content.some(
        (block) =>
          block.type !== "meta" &&
          typeof block.text === "string" &&
          block.text.trim().length > 0,
      );

      if (!draft.title.trim() && !hasMeaningfulContent) {
        ctx.addIssue({
          code: "custom",
          path: ["content"],
          message: "Draft must contain meaningful text",
        });
      }
    }),
});
