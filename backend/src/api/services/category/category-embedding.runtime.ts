/** @format */

const MODEL_ID =
  "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2";
const EMBEDDING_DIMENSIONS = 384;

export type CategoryFeatureExtractor = ((
  texts: string[],
  options: { pooling: "mean"; normalize: true },
) => Promise<{ tolist(): unknown }>) & {
  tokenizer?: {
    encode(
      text: string,
      options?: { add_special_tokens?: boolean },
    ): number[];
    decode(
      tokenIds: number[],
      options?: {
        skip_special_tokens?: boolean;
        clean_up_tokenization_spaces?: boolean;
      },
    ): string;
  };
};

type ModelLoader = () => Promise<CategoryFeatureExtractor>;

async function loadEmbeddingModel(): Promise<CategoryFeatureExtractor> {
  const { pipeline } = await import("@huggingface/transformers");

  return pipeline("feature-extraction", MODEL_ID, {
    dtype: "fp32",
    model_file_name: "model_quint8_avx2",
  });
}

export function createCategoryEmbeddingRuntime(
  loadModel: ModelLoader = loadEmbeddingModel,
) {
  let modelPromise: Promise<CategoryFeatureExtractor> | undefined;

  const getModel = () => {
    if (!modelPromise) {
      modelPromise = loadModel().catch((error: unknown) => {
        modelPromise = undefined;
        throw error;
      });
    }

    return modelPromise;
  };

  const embedTexts = async (texts: string[]): Promise<number[][]> => {
    if (texts.length === 0) return [];
    if (texts.some((text) => !text.trim())) {
      throw new Error("Category embedding text cannot be empty");
    }

    const extractor = await getModel();
    const output = await extractor(texts, {
      pooling: "mean",
      normalize: true,
    });
    const vectors = output.tolist();

    if (!Array.isArray(vectors) || vectors.length !== texts.length) {
      throw new Error(
        `Expected ${texts.length} category embeddings; received an invalid result`,
      );
    }

    return vectors.map((vector, index) => {
      if (
        !Array.isArray(vector) ||
        vector.length !== EMBEDDING_DIMENSIONS ||
        !vector.every(
          (value): value is number =>
            typeof value === "number" && Number.isFinite(value),
        )
      ) {
        throw new Error(
          `Expected a ${EMBEDDING_DIMENSIONS}-dimensional category embedding at index ${index}`,
        );
      }

      return vector;
    });
  };

  const getTokenizer = async () => {
    const tokenizer = (await getModel()).tokenizer;
    if (!tokenizer) {
      throw new Error("The embedding pipeline does not expose its tokenizer");
    }

    return tokenizer;
  };

  const tokenizeText = async (
    text: string,
    addSpecialTokens = true,
  ): Promise<number[]> => {
    const tokenizer = await getTokenizer();
    return tokenizer.encode(text, { add_special_tokens: addSpecialTokens });
  };

  const decodeTokenIds = async (tokenIds: number[]): Promise<string> => {
    const tokenizer = await getTokenizer();
    return tokenizer.decode(tokenIds, {
      skip_special_tokens: true,
      clean_up_tokenization_spaces: false,
    });
  };

  return { embedTexts, tokenizeText, decodeTokenIds };
}

const categoryEmbeddingRuntime = createCategoryEmbeddingRuntime();

export const embedCategoryTexts = categoryEmbeddingRuntime.embedTexts;
export const embedTexts = categoryEmbeddingRuntime.embedTexts;
export const tokenizeText = categoryEmbeddingRuntime.tokenizeText;
export const decodeTokenIds = categoryEmbeddingRuntime.decodeTokenIds;
