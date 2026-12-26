import dotenv from "dotenv";
import path from "node:path";

if (!process.env.NODE_ENV) process.env.NODE_ENV = "development";

export const isDev = process.env.NODE_ENV === "development";
const isProduction = process.env.NODE_ENV === "production";

if (!isDev && !isProduction) {
  throw new Error("NODE_ENV must be either development or production.");
}

if (isDev) {
  const { error } = dotenv.config({
    path: path.resolve(__dirname, "../config.dev.env"),
    override: true,
  });
  if (error) {
    throw new Error(
      "Unable to load backend/config.dev.env for local development.",
    );
  }
}

const database = isDev
  ? process.env.DATABASE_LOCAL
  : process.env.DATABASE_CLOUD;

if (!database) {
  throw new Error(
    `${isDev ? "DATABASE_LOCAL" : "DATABASE_CLOUD"} environment variable is not set.`,
  );
}

if (!process.env.REDIS_URL) {
  throw new Error("REDIS_URL environment variable is not set.");
}

let databaseConnection = database;
if (isProduction) {
  const password = process.env.DATABASE_PASSWORD;
  if (!password) {
    throw new Error(
      "DATABASE_PASSWORD environment variable is missing for production cloud connection.",
    );
  }
  databaseConnection = database.replace("<PASSWORD>", password);
}

export const DATABASE = databaseConnection;
