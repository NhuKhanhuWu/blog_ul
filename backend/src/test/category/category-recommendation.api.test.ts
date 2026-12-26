/** @format */

import express from "express";
import { Server } from "node:http";
import { AddressInfo } from "node:net";
import { CategoryModel } from "../../api/models/category.model";
import { BlogModel } from "../../api/models/blog.model";
import globalErrHandler from "../../api/controllers/error.controller";
import categoryRouter from "../../api/routers/category.router";
import { generateBlogEmbedding } from "../../api/services/blog/blog-embedding.service";
import { recommendCategoriesForEmbedding } from "../../api/services/category/category-recommendation.service";
import {
  CATEGORY_RECOMMENDATION_BODY_LIMIT_BYTES,
  jsonBodyParser,
} from "../../api/middlewares/json-body-parser.middleware";
import { updateBlogSchema } from "../../api/validation/blog.validation";
import { validateRequest } from "../../api/validation/validateRequest";

jest.mock("../../api/middlewares/auth.middleware", () => ({
  protect: (
    req: { headers: { authorization?: string } },
    _res: unknown,
    next: (error?: Error) => void,
  ) => {
    if (req.headers.authorization === "Bearer api-test-token") {
      return next();
    }

    const error = Object.assign(new Error("Not authenticated"), {
      statusCode: 401,
      status: "fail",
      isOperational: true,
    });
    return next(error);
  },
}));

jest.mock("../../api/services/blog/blog-embedding.service", () => ({
  generateBlogEmbedding: jest.fn(),
}));

jest.mock(
  "../../api/services/category/category-recommendation.service",
  () => ({
    recommendCategoriesForEmbedding: jest.fn(),
  }),
);

const api = express();
api.use(jsonBodyParser);
api.patch(
  "/api/v1/blog/:id",
  validateRequest(updateBlogSchema),
  (req, res) => res.status(200).json({ blockCount: req.body.content.length }),
);
api.use("/api/v1/category", categoryRouter);
api.use(globalErrHandler);

const validDraft = {
  title: "Understanding Modern Web Development",
  content: [
    {
      type: "paragraph",
      text: "Modern web development involves several technologies.",
    },
    { type: "section", text: "Frontend Development" },
    {
      type: "paragraph",
      text: "React is commonly used to build interactive user interfaces.",
    },
  ],
};

let server: Server | undefined;
let baseUrl = "";

beforeAll(async () => {
  server = api.listen(0);
  await new Promise<void>((resolve, reject) => {
    server?.once("listening", resolve);
    server?.once("error", reject);
  });

  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  if (!server) return;
  await new Promise<void>((resolve, reject) => {
    server?.close((error) => (error ? reject(error) : resolve()));
  });
});

beforeEach(() => {
  jest.clearAllMocks();
  (generateBlogEmbedding as jest.Mock).mockResolvedValue(
    Array<number>(384).fill(0.25),
  );
  (recommendCategoriesForEmbedding as jest.Mock).mockResolvedValue([]);
  jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

async function postRecommendation(
  body: unknown,
  options: { authenticated?: boolean; rawBody?: string } = {},
): Promise<Response> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (options.authenticated !== false) {
    headers.authorization = "Bearer api-test-token";
  }

  return fetch(`${baseUrl}/api/v1/category/recommend`, {
    method: "POST",
    headers,
    body: options.rawBody ?? JSON.stringify(body),
  });
}

describe("POST /api/v1/category/recommend", () => {
  it("returns recommendations with raw scores without requiring a saved blog ID", async () => {
    expect(
      Buffer.byteLength(JSON.stringify(validDraft), "utf8"),
    ).toBeLessThan(CATEGORY_RECOMMENDATION_BODY_LIMIT_BYTES);
    const articleEmbedding = Array<number>(384).fill(0.25);
    (generateBlogEmbedding as jest.Mock).mockResolvedValue(articleEmbedding);
    (recommendCategoriesForEmbedding as jest.Mock).mockResolvedValue([
      {
        categoryId: "category-1",
        name: "Technology",
        similarity: 0.783421,
      },
      {
        categoryId: "category-2",
        name: "Programming",
        similarity: -0.125,
      },
    ]);

    const response = await postRecommendation(validDraft);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      status: "success",
      data: {
        recommendations: [
          {
            categoryId: "category-1",
            name: "Technology",
            score: 0.783421,
          },
          {
            categoryId: "category-2",
            name: "Programming",
            score: -0.125,
          },
        ],
      },
    });
    expect(generateBlogEmbedding).toHaveBeenCalledWith(validDraft);
    expect(recommendCategoriesForEmbedding).toHaveBeenCalledWith(
      articleEmbedding,
    );
  });

  it("returns a valid empty list when there are no cached category recommendations", async () => {
    const response = await postRecommendation(validDraft);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      status: "success",
      data: { recommendations: [] },
    });
  });

  it("requires authentication and does not run embedding for anonymous requests", async () => {
    const response = await postRecommendation(validDraft, {
      authenticated: false,
    });

    expect(response.status).toBe(401);
    expect(generateBlogEmbedding).not.toHaveBeenCalled();
  });

  it("rejects category assignments in the request body", async () => {
    const response = await postRecommendation({
      ...validDraft,
      categories: ["507f1f77bcf86cd799439011"],
    });

    expect(response.status).toBe(400);
    expect(generateBlogEmbedding).not.toHaveBeenCalled();
  });

  it.each([
    ["missing title", { content: validDraft.content }],
    ["missing content", { title: validDraft.title }],
    [
      "malformed content",
      { title: validDraft.title, content: [{ type: "paragraph", text: 1 }] },
    ],
    [
      "unsupported block type",
      {
        title: validDraft.title,
        content: [{ type: "unsupported", text: "Some text" }],
      },
    ],
    [
      "empty meaningful text",
      {
        title: "   ",
        content: [{ type: "paragraph", text: " \n\t " }],
      },
    ],
  ])("rejects %s before embedding", async (_name, body) => {
    const response = await postRecommendation(body);

    expect(response.status).toBe(400);
    expect(generateBlogEmbedding).not.toHaveBeenCalled();
  });

  it("rejects request bodies over the recommendation limit", async () => {
    const largeDraft = {
      title: "Large draft",
      content: Array.from({ length: 5 }, () => ({
        type: "paragraph",
        text: "\n".repeat(10000),
      })),
    };

    expect(
      Buffer.byteLength(JSON.stringify(largeDraft), "utf8"),
    ).toBeGreaterThan(CATEGORY_RECOMMENDATION_BODY_LIMIT_BYTES);
    expect(
      Buffer.byteLength(JSON.stringify(largeDraft), "utf8"),
    ).toBeLessThan(100 * 1024);

    const response = await postRecommendation(largeDraft);

    expect(response.status).toBe(413);
    expect(generateBlogEmbedding).not.toHaveBeenCalled();
  });

  it("preserves the existing larger JSON body allowance for blog updates", async () => {
    const content = Array.from({ length: 2300 }, () => ({
      type: "paragraph",
      text: "a",
    }));
    const body = JSON.stringify({ content });

    expect(Buffer.byteLength(body, "utf8")).toBeGreaterThan(
      CATEGORY_RECOMMENDATION_BODY_LIMIT_BYTES,
    );
    expect(Buffer.byteLength(body, "utf8")).toBeLessThan(100 * 1024);
    expect(updateBlogSchema.safeParse({ body: { content } }).success).toBe(
      true,
    );

    const response = await fetch(`${baseUrl}/api/v1/blog/test-blog`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body,
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ blockCount: 2300 });
  });

  it("sanitizes malformed JSON and oversized parser errors", async () => {
    const malformedResponse = await postRecommendation(null, {
      rawBody: '{"title":',
    });
    expect(malformedResponse.status).toBe(400);
    await expect(malformedResponse.json()).resolves.toMatchObject({
      status: "fail",
      message: "Invalid JSON request body",
    });

    const oversizedResponse = await postRecommendation(null, {
      rawBody: JSON.stringify({ data: "x".repeat(110000) }),
    });
    expect(oversizedResponse.status).toBe(413);
    await expect(oversizedResponse.json()).resolves.toMatchObject({
      status: "fail",
      message: "Request body is too large",
    });
  });

  it("returns a sanitized server error when article embedding fails", async () => {
    (generateBlogEmbedding as jest.Mock).mockRejectedValue(
      new Error("private model path"),
    );

    const response = await postRecommendation(validDraft);

    expect(response.status).toBe(500);
    const result = await response.json();
    expect(result).toEqual({
      status: "error",
      message: "Unable to generate category recommendations",
    });
    expect(JSON.stringify(result)).not.toContain("private model path");
    expect(console.error).toHaveBeenCalled();
    expect(recommendCategoriesForEmbedding).not.toHaveBeenCalled();
  });

  it.each([
    ["recommendation failure", new Error("category database unavailable")],
    ["invalid cached embedding", new Error("Invalid category embedding")],
    ["unexpected internal error", new TypeError("internal detail")],
  ])("returns a sanitized server error for %s", async (_name, error) => {
    (recommendCategoriesForEmbedding as jest.Mock).mockRejectedValue(error);

    const response = await postRecommendation(validDraft);

    expect(response.status).toBe(500);
    const result = await response.json();
    expect(result).toEqual({
      status: "error",
      message: "Unable to generate category recommendations",
    });
    expect(JSON.stringify(result)).not.toContain(error.message);
    expect(console.error).toHaveBeenCalled();
  });

  it("does not create or update blogs or categories", async () => {
    const blogCreate = jest.spyOn(BlogModel, "create");
    const blogUpdate = jest.spyOn(BlogModel, "findOneAndUpdate");
    const blogUpdateById = jest.spyOn(BlogModel, "findByIdAndUpdate");
    const categoryCreate = jest.spyOn(CategoryModel, "create");

    const response = await postRecommendation(validDraft);

    expect(response.status).toBe(200);
    expect(blogCreate).not.toHaveBeenCalled();
    expect(blogUpdate).not.toHaveBeenCalled();
    expect(blogUpdateById).not.toHaveBeenCalled();
    expect(categoryCreate).not.toHaveBeenCalled();
  });
});
