/** @format */

import express from "express";
import { getCategories } from "../controllers/category/get-category.controller";
import { recommendCategories } from "../controllers/category/recommend-categories.controller";
import { protect } from "../middlewares/auth.middleware";
import { validateRequest } from "../validation/validateRequest";
import { categoryRecommendationSchema } from "../validation/category-recommendation.validation";

const categoryRouter = express.Router();

categoryRouter
  .route("/recommend")
  .post(
    protect,
    validateRequest(categoryRecommendationSchema),
    recommendCategories,
  );

// get category
categoryRouter.route("/").get(getCategories);

export default categoryRouter;
