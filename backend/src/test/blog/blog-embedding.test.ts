/** @format */

import { generateBlogEmbedding, aggregateBlogChunkEmbeddings } from "../../api/services/blog/blog-embedding.service";
import {
  chunkBlogText,
  BLOG_MODEL_MAX_TOKENS,
} from "../../api/utils/blog/chunk-blog-text";
import { extractBlogText } from "../../api/utils/blog/extract-blog-text";
import { BlogModel } from "../../api/models/blog.model";
import {
  decodeTokenIds,
  embedTexts,
  tokenizeText,
} from "../../api/services/category/category-embedding.runtime";

jest.mock("../../api/services/category/category-embedding.runtime", () => ({
  decodeTokenIds: jest.fn(),
  embedCategoryTexts: jest.fn(),
  embedTexts: jest.fn(),
  tokenizeText: jest.fn(),
}));

const tokenIds = new Map<string, number>();
const tokenWords = new Map<number, string>();
let nextTokenId = 10;

function getTokenId(word: string): number {
  let tokenId = tokenIds.get(word);
  if (tokenId === undefined) {
    tokenId = nextTokenId++;
    tokenIds.set(word, tokenId);
    tokenWords.set(tokenId, word);
  }
  return tokenId;
}

const representativeBlog = {
  title: "Starting a Career in the UK Civil Service",
  content: [
    {
      type: "title",
      text: "Graduate recruitment routes",
    },
    {
      type: "meta",
      text: "Internal editorial note; omit from the article embedding.",
    },
    {
      type: "section",
      text: "What the schemes offer",
    },
    {
      type: "paragraph",
      text: "The Civil Service Fast Stream offers graduates structured training and placements across government departments.",
    },
    {
      type: "image",
      img: "https://example.com/graduate-scheme.jpg",
      note: "A caption that is deliberately excluded.",
    },
    {
      type: "quote",
      text: "Public service is about making a practical difference to people's lives.",
    },
    {
      type: "highlight",
      text: "Applications usually require evidence of communication and problem-solving skills.",
    },
    {
      type: "paragraph",
      text: " ",
    },
  ],
};

function makeVector(first = 1, second = 0): number[] {
  const vector = Array<number>(384).fill(0);
  vector[0] = first;
  vector[1] = second;
  return vector;
}

describe("blog embedding", () => {
  beforeEach(() => {
    tokenIds.clear();
    tokenWords.clear();
    nextTokenId = 10;

    jest.clearAllMocks();
    (tokenizeText as jest.Mock).mockImplementation(
      async (text: string, addSpecialTokens = true) => {
        const tokens = text.match(/\S+/g)?.map(getTokenId) ?? [];
        return addSpecialTokens ? [1, ...tokens, 2] : tokens;
      },
    );
    (decodeTokenIds as jest.Mock).mockImplementation(
      async (tokens: number[]) =>
        tokens.map((token) => tokenWords.get(token) ?? "").join(" "),
    );
    (embedTexts as jest.Mock).mockImplementation(async (texts: string[]) =>
      texts.map(() => makeVector()),
    );
  });

  it("extracts the blog title and supported text blocks in order", () => {
    expect(extractBlogText(representativeBlog)).toBe(
      [
        representativeBlog.title,
        "Graduate recruitment routes",
        "What the schemes offer",
        "The Civil Service Fast Stream offers graduates structured training and placements across government departments.",
        "Public service is about making a practical difference to people's lives.",
        "Applications usually require evidence of communication and problem-solving skills.",
      ].join("\n\n"),
    );
  });

  it("accepts a Mongoose Blog document by converting it to plain data", () => {
    const blog = new BlogModel({
      title: "A persisted draft",
      content: [
        { type: "paragraph", text: "Its content is stored as subdocuments." },
        { type: "image", img: "https://example.com/image.jpg" },
      ],
    });

    expect(extractBlogText(blog)).toBe(
      "A persisted draft\n\nIts content is stored as subdocuments.",
    );
  });

  it("rejects malformed blog and content block structures", () => {
    expect(() => extractBlogText(null)).toThrow("must be an object");
    expect(() => extractBlogText({ title: "Draft" })).toThrow(
      "content must be an array",
    );
    expect(() => extractBlogText({ content: [null] })).toThrow(
      "block at index 0 is malformed",
    );
    expect(() =>
      extractBlogText({ content: [{ type: "paragraph", text: 42 }] }),
    ).toThrow('Text is required for "paragraph" block');
    expect(() =>
      extractBlogText({ content: [{ type: "unknown", text: "text" }] }),
    ).toThrow('Unsupported blog content block type "unknown"');
    expect(() =>
      extractBlogText({ content: [{ type: "image", img: "not-a-url" }] }),
    ).toThrow("Image must be a valid URL");
  });

  it("ignores empty and whitespace-only text and rejects an empty article", async () => {
    const extracted = extractBlogText({
      title: "  ",
      content: [
        { type: "paragraph", text: "" },
        { type: "section", text: " \n\t " },
        { type: "meta", text: "ignored" },
        { type: "image", img: "https://example.com/image.jpg" },
      ],
    });

    expect(extracted).toBe("");
    await expect(generateBlogEmbedding({ content: [] })).rejects.toThrow(
      "Blog has no meaningful text to embed",
    );
    expect(embedTexts).not.toHaveBeenCalled();
  });

  it("chunks a long article at sentence boundaries with bounded overlap", async () => {
    const article = Array.from(
      { length: 55 },
      (_, index) =>
        `Sentence${index} explains graduate recruitment and public service careers.`,
    ).join(" ");

    const chunks = await chunkBlogText(article);

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.tokenCount <= BLOG_MODEL_MAX_TOKENS))
      .toBe(true);
    expect(chunks.some((chunk) => chunk.overlappingTokenCount > 0)).toBe(true);
  });

  it("splits an unusually long sentence by tokenizer IDs and re-counts chunks", async () => {
    const sentence = `${Array.from(
      { length: 230 },
      (_, index) => `token${index}`,
    ).join(" ")}.`;

    const chunks = await chunkBlogText(sentence);

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.tokenCount <= BLOG_MODEL_MAX_TOKENS))
      .toBe(true);
    expect(chunks.slice(1).every((chunk) => chunk.overlappingTokenCount > 0))
      .toBe(true);
  });

  it("generates one normalized 384-dimensional vector for a short article", async () => {
    (embedTexts as jest.Mock).mockResolvedValue([makeVector(3, 4)]);

    const embedding = await generateBlogEmbedding(representativeBlog);
    const norm = Math.sqrt(
      embedding.reduce((sum, value) => sum + value ** 2, 0),
    );

    expect(embedding).toHaveLength(384);
    expect(norm).toBeCloseTo(1);
    expect(embedTexts).toHaveBeenCalledTimes(1);
    expect(embedTexts).toHaveBeenCalledWith([
      expect.stringContaining("The Civil Service Fast Stream"),
    ]);
    expect(embedTexts).not.toHaveBeenCalledWith([
      expect.stringContaining("deliberately excluded"),
    ]);
  });

  it("embeds long articles in ordered batches of at most 16 chunks", async () => {
    const content = Array.from({ length: 17 }, (_, blockIndex) => ({
      type: "paragraph",
      text: `${Array.from(
        { length: 130 },
        (_, wordIndex) => `block${blockIndex}word${wordIndex}`,
      ).join(" ")}.`,
    }));

    const embedding = await generateBlogEmbedding({
      title: "A long article",
      content,
    });

    const batchSizes = (embedTexts as jest.Mock).mock.calls.map(
      ([texts]: [string[]]) => texts.length,
    );
    expect(batchSizes.length).toBeGreaterThan(1);
    expect(batchSizes.every((size: number) => size <= 16)).toBe(true);
    expect(embedding).toHaveLength(384);
  });

  it("weights chunk aggregation by unique tokens and normalizes the result", () => {
    const chunks = [
      {
        text: "first",
        tokenCount: 12,
        contentTokenCount: 10,
        overlappingTokenCount: 0,
      },
      {
        text: "second",
        tokenCount: 8,
        contentTokenCount: 6,
        overlappingTokenCount: 2,
      },
    ];

    const embedding = aggregateBlogChunkEmbeddings(chunks, [
      makeVector(1),
      makeVector(0, 1),
    ]);

    expect(embedding).toHaveLength(384);
    expect(embedding[0]).toBeCloseTo(10 / Math.sqrt(116));
    expect(embedding[1]).toBeCloseTo(4 / Math.sqrt(116));
    expect(
      Math.sqrt(embedding.reduce((sum, value) => sum + value ** 2, 0)),
    ).toBeCloseTo(1);
  });
});
