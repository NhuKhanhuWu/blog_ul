import { performance } from "node:perf_hooks";
import { pipeline } from "@huggingface/transformers";

const MODEL_ID =
  "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2";

const memoryInMb = (bytes) => Number((bytes / 1024 / 1024).toFixed(1));
const memorySnapshot = () => process.memoryUsage();

const initialMemory = memorySnapshot();
let peakRss = initialMemory.rss;
const memoryMonitor = setInterval(() => {
  peakRss = Math.max(peakRss, memorySnapshot().rss);
}, 100);

const formatMemory = (memory) =>
  `RSS ${memoryInMb(memory.rss)} MB, heap ${memoryInMb(memory.heapUsed)} MB`;

const cosineSimilarity = (a, b) => {
  const dotProduct = a.reduce((sum, value, index) => sum + value * b[index], 0);
  const normA = Math.sqrt(a.reduce((sum, value) => sum + value ** 2, 0));
  const normB = Math.sqrt(b.reduce((sum, value) => sum + value ** 2, 0));

  return normA === 0 || normB === 0 ? 0 : dotProduct / (normA * normB);
};

try {
  console.log(`Loading ${MODEL_ID} with Transformers.js...`);
  const loadStarted = performance.now();
  // Select the repository's AVX2 quantized graph; it is smaller than model.onnx.
  const extractor = await pipeline("feature-extraction", MODEL_ID, {
    dtype: "fp32",
    model_file_name: "model_quint8_avx2",
  });
  const loadDurationMs = Math.round(performance.now() - loadStarted);

  const examples = [
    "The government offers graduate schemes for recent university graduates.",
    "Recent graduates can apply to graduate recruitment programmes in the civil service.",
    "A chocolate cake is baked with flour, sugar, and cocoa powder.",
    "Chương trình tuyển dụng sinh viên mới tốt nghiệp vào cơ quan nhà nước.",
    "Sinh viên vừa ra trường có thể ứng tuyển vào các chương trình tuyển dụng của chính phủ.",
    "Món bánh sô cô la được làm từ bột mì, đường và bột ca cao.",
  ];

  const inferenceStarted = performance.now();
  const output = await extractor(examples, {
    pooling: "mean",
    normalize: true,
  });
  const inferenceDurationMs = Math.round(performance.now() - inferenceStarted);
  const vectors = output.tolist();

  if (
    vectors.length !== examples.length ||
    vectors.some((row) => row.length !== 384)
  ) {
    throw new Error(
      `Expected ${examples.length} vectors of 384 dimensions; got ${vectors.length} vectors with dimensions ${vectors.map((row) => row.length).join(", ")}.`,
    );
  }

  const comparisons = {
    englishRelated: cosineSimilarity(vectors[0], vectors[1]),
    englishUnrelated: cosineSimilarity(vectors[0], vectors[2]),
    vietnameseRelated: cosineSimilarity(vectors[3], vectors[4]),
    vietnameseUnrelated: cosineSimilarity(vectors[3], vectors[5]),
  };

  console.log(`Dimensions: ${vectors[0].length}`);
  console.log("Cosine similarity:", comparisons);
  console.log(`Model load: ${(loadDurationMs / 1000).toFixed(1)} s`);
  console.log(`Batch inference: ${(inferenceDurationMs / 1000).toFixed(1)} s`);
  console.log(`Memory at start: ${formatMemory(initialMemory)}`);
  const finalMemory = memorySnapshot();
  peakRss = Math.max(peakRss, finalMemory.rss);
  console.log(`Memory after inference: ${formatMemory(finalMemory)}`);
  console.log(`Peak sampled RSS: ${memoryInMb(peakRss)} MB`);

  if (
    comparisons.englishRelated <= comparisons.englishUnrelated ||
    comparisons.vietnameseRelated <= comparisons.vietnameseUnrelated
  ) {
    throw new Error("Related sentences did not outrank unrelated sentences.");
  }

  console.log("Embedding experiment passed.");
} finally {
  clearInterval(memoryMonitor);
}
