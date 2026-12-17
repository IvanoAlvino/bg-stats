import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
const state = globalThis as typeof globalThis & { bgDb?: PrismaClient };

export function database() {
  if (!process.env.DATABASE_URL)
    throw new Error("Missing database configuration");
  return (state.bgDb ??= new PrismaClient({
    adapter: new PrismaPg({
      connectionString: process.env.DATABASE_URL,
      max: 5,
      connectionTimeoutMillis: 2500,
      statement_timeout: 3000,
    }),
  }));
}
export async function settings() {
  return database().settings.findUniqueOrThrow({
    where: { id: 1 },
    select: { theme: true },
  });
}
