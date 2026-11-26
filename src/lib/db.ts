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
      max: 10,
      idleTimeoutMillis: 30_000,
    });

  globalForPrisma.pgPool = pool;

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

function getPrismaClient(): PrismaClient {
  if (hasCurrentDelegates(globalForPrisma.prisma)) {
    return globalForPrisma.prisma;
  }

  const client = createPrismaClient();
  globalForPrisma.prisma = client;
  return client;
}

// Lazy proxy so Next.js build-time route collection can import `@/lib/db`
// without requiring a live DATABASE_URL during `docker build`.
export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop, receiver) {
    if (prop === "then" || prop === Symbol.toStringTag) {
      return undefined;
    }
    const client = getPrismaClient();
    const value = Reflect.get(client as unknown as object, prop, receiver);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
