import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  pgPool?: Pool;
};

function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL environment variable is not set.");
  }

  const pool =
    globalForPrisma.pgPool ??
    new Pool({
      connectionString,
    });

  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.pgPool = pool;
  }

  const adapter = new PrismaPg(pool);
  return new PrismaClient({ adapter });
}

function hasCurrentDelegates(client: PrismaClient | undefined): client is PrismaClient {
  if (!client) return false;
  const candidate = client as unknown as Record<string, unknown>;
  return (
    typeof candidate.visualLesson === "object" &&
    candidate.visualLesson !== null &&
    typeof candidate.visualLessonProgress === "object" &&
    candidate.visualLessonProgress !== null &&
    "excalidrawPlan" in client &&
    typeof candidate.excalidrawPlan === "object" &&
    candidate.excalidrawPlan !== null &&
    "excalidrawSession" in client &&
    typeof candidate.excalidrawSession === "object" &&
    candidate.excalidrawSession !== null
  );
}

export const prisma: PrismaClient = hasCurrentDelegates(globalForPrisma.prisma)
  ? globalForPrisma.prisma
  : createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
