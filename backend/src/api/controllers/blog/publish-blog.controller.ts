/** @format */

import z from "zod";
import { BlogModel } from "../../models/blog.model";
import AppError from "../../utils/error/app-error";
import catchAsync from "../../utils/error/catch-async";
import { moveBlogImageToPublish } from "../../supabase/uploadImages";
import { publishBlogDataSchema } from "../../validation/blog.validation";

export const publishBlog = catchAsync(async (req, res) => {
  const { id: blogId } = req.params;
  const userId = req.user?.id;

  if (!userId) throw new AppError("Not authenticated!", 401);
  if (!blogId) throw new AppError("Blog id required", 400);

  // find blog
  const blog = await BlogModel.findOne({
    _id: blogId,
    userId,
  });

  if (!blog) throw new AppError("Blog not found", 404);

  // Validate plain data so strict content schemas do not see Mongoose internals.
  const blogData = blog.toObject?.() ?? blog;
  const validatedBlog = publishBlogDataSchema.safeParse(blogData);

  if (!validatedBlog.success) {
    return res.status(400).json({
      status: "fail",
      message: "Blog is not ready to publish",
      errors: validatedBlog.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  for (const block of blog.content) {
    if (block.type !== "image" || block.isEmbed || !block.img) continue;

    const publishedUrl = await moveBlogImageToPublish(
      userId,
      blogId,
      block.img,
    );

    if (publishedUrl) {
      block.img = publishedUrl;
    }
  }

  // Publish
  blog.isDraft = false;

  if (!blog.pub_date) {
    blog.pub_date = new Date();
  }

  const publishedBlog = await blog.save();

  res.status(200).json({
    status: "success",
    message: "Blog published successfully",
    ...publishedBlog.toObject(),
  });
});
