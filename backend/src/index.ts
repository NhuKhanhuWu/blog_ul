/** @format */
import { DATABASE } from "./load-env";
import mongoose from "mongoose";
import app from "./app";
import { connectRedis } from "./api/utils/redis";
import { initializeCategoryEmbeddingCache } from "./api/services/category/category-embedding.service";

// run server
const startServer = async () => {
  try {
    // connect db
    await mongoose.connect(DATABASE);

    // Initialize embeddings before accepting requests.
    await initializeCategoryEmbeddingCache();

    // connect redis
    await connectRedis();

    // start server
    const port = process.env.PORT || 3000;
    app.listen(port, () => {
      console.log(`✅ App running on port ${port}...`);
    });
  } catch (error) {
    console.error("❌ server initialization error:", error);
    process.exit(1);
  }
};

startServer();
