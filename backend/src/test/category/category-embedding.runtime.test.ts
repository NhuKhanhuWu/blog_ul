/** @format */

import {
  CategoryFeatureExtractor,
  createCategoryEmbeddingRuntime,
} from "../../api/services/category/category-embedding.runtime";

const createExtractor = () => {
  const extractor = jest.fn(
    async (
      texts: string[],
      _options: { pooling: "mean"; normalize: true },
    ) => ({
      tolist: () => texts.map((_, index) => Array(384).fill(index + 1)),
    }),
  );

  return extractor satisfies CategoryFeatureExtractor;
};

describe("category embedding runtime", () => {
  it("loads one model for repeated embedding requests", async () => {
    const extractor = createExtractor();
    const loadModel = jest.fn().mockResolvedValue(extractor);
    const runtime = createCategoryEmbeddingRuntime(loadModel);

    const first = await runtime.embedTexts(["first", "second"]);
    const second = await runtime.embedTexts(["third"]);

    expect(loadModel).toHaveBeenCalledTimes(1);
    expect(extractor).toHaveBeenCalledTimes(2);
    expect(extractor).toHaveBeenNthCalledWith(1, ["first", "second"], {
      pooling: "mean",
      normalize: true,
    });
    expect(first).toHaveLength(2);
    expect(second[0]).toHaveLength(384);
  });

  it("shares a concurrent model initialization promise", async () => {
    const extractor = createExtractor();
    let resolveModel: (model: CategoryFeatureExtractor) => void = () => {};
    const modelLoad = new Promise<CategoryFeatureExtractor>((resolve) => {
      resolveModel = resolve;
    });
    const loadModel = jest.fn(() => modelLoad);
    const runtime = createCategoryEmbeddingRuntime(loadModel);

    const first = runtime.embedTexts(["first"]);
    const second = runtime.embedTexts(["second"]);

    expect(loadModel).toHaveBeenCalledTimes(1);
    resolveModel(extractor);
    await Promise.all([first, second]);

    expect(extractor).toHaveBeenCalledTimes(2);
  });

  it("allows another model initialization after a load failure", async () => {
    const extractor = createExtractor();
    let attempts = 0;
    const loadModel = jest.fn(async () => {
      attempts++;
      if (attempts === 1) throw new Error("temporary model load failure");
      return extractor;
    });
    const runtime = createCategoryEmbeddingRuntime(loadModel);

    await expect(runtime.embedTexts(["first"])).rejects.toThrow(
      "temporary model load failure",
    );
    await expect(runtime.embedTexts(["retry"])).resolves.toHaveLength(1);

    expect(loadModel).toHaveBeenCalledTimes(2);
  });

  it("uses a single batch inference for the supplied texts", async () => {
    const extractor = createExtractor();
    const runtime = createCategoryEmbeddingRuntime(async () => extractor);

    const vectors = await runtime.embedTexts(["one", "two", "three"]);

    expect(extractor).toHaveBeenCalledTimes(1);
    expect(extractor.mock.calls[0]?.[0]).toEqual(["one", "two", "three"]);
    expect(vectors.map((vector) => vector[0])).toEqual([1, 2, 3]);
  });

  it("shares its tokenizer and embedding model instance", async () => {
    const extractor = Object.assign(createExtractor(), {
      tokenizer: {
        encode: jest.fn(() => [10, 20]),
        decode: jest.fn(() => "decoded"),
      },
    });
    const loadModel = jest.fn().mockResolvedValue(extractor);
    const runtime = createCategoryEmbeddingRuntime(loadModel);

    await expect(runtime.tokenizeText("text")).resolves.toEqual([10, 20]);
    await expect(runtime.decodeTokenIds([10])).resolves.toBe("decoded");
    await runtime.embedTexts(["text"]);

    expect(loadModel).toHaveBeenCalledTimes(1);
    expect(extractor.tokenizer.encode).toHaveBeenCalledWith("text", {
      add_special_tokens: true,
    });
    expect(extractor.tokenizer.decode).toHaveBeenCalledWith([10], {
      skip_special_tokens: true,
      clean_up_tokenization_spaces: false,
    });
  });
});
