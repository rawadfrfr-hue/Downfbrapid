import { PrismaClient } from '@prisma/client';

declare global {
  var __savevibePrisma: PrismaClient | undefined;
  var __savevibePrismaUrl: string | undefined;
}

function getNormalizedDatabaseUrl(): string | null {
  const raw = process.env.DATABASE_URL;
  if (!raw) return null;

  const cleaned = raw.trim().replace(/^(['"])(.*)\1$/, '$2').trim();
  if (!cleaned) return null;

  if (!cleaned.startsWith('postgresql://') && !cleaned.startsWith('postgres://')) {
    return null;
  }

  try {
    const parsed = new URL(cleaned);
    if (
      (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') ||
      !parsed.hostname
    ) {
      return null;
    }
    return cleaned;
  } catch {
    return null;
  }
}

export function isPrismaDatabaseConfigured(): boolean {
  return getNormalizedDatabaseUrl() !== null;
}

export function getPrismaClient(): PrismaClient | null {
  const url = getNormalizedDatabaseUrl();
  if (!url) {
    return null;
  }

  if (!globalThis.__savevibePrisma || globalThis.__savevibePrismaUrl !== url) {
    globalThis.__savevibePrisma = new PrismaClient({
      datasourceUrl: url,
      log: process.env.NODE_ENV === 'development' ? ['warn'] : ['error'],
    });
    globalThis.__savevibePrismaUrl = url;
  }

  return globalThis.__savevibePrisma;
}
