/** @format */

import express, { RequestHandler } from "express";

export const CATEGORY_RECOMMENDATION_BODY_LIMIT_BYTES = 64 * 1024;

const defaultJsonParser = express.json();
const categoryRecommendationJsonParser = express.json({
  limit: CATEGORY_RECOMMENDATION_BODY_LIMIT_BYTES,
});

export const jsonBodyParser: RequestHandler = (req, res, next) => {
  const requestPath = req.path.replace(/\/+$/, "") || "/";
  const isCategoryRecommendation =
    req.method === "POST" &&
    requestPath === "/api/v1/category/recommend";

  return isCategoryRecommendation
    ? categoryRecommendationJsonParser(req, res, next)
    : defaultJsonParser(req, res, next);
};
