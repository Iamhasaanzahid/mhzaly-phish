import type { AnalysisResult, InputKind, Verdict } from './types';
import { getBrowserStorage, readStorage, removeStorage, writeStorage, type StorageLike } from './storage';

export const HISTORY_KEY = 'mhzaly.history.v1';
export const HISTORY_LIMIT = 50;
export const HISTORY_TEXT_LIMIT = 600;
export const HISTORY_PREVIEW_LIMIT = 120;

export interface HistoryEntry {
  id: string;
  createdAt: string;
  inputKind: InputKind;
  /** Input text (capped) so the user can re-run the check. */
  text: string;
  /** Short single-line preview for the list. */
  preview: string;
  score: number;
  verdict: Verdict;
  simulated: boolean;
}

function isVerdict(value: unknown): value is Verdict {
  return value === 'SAFE' || value === 'SUSPICIOUS' || value === 'DANGEROUS';
}

function isEntry(value: unknown): value is HistoryEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === 'string' &&
    typeof entry.createdAt === 'string' &&
    typeof entry.text === 'string' &&
    typeof entry.preview === 'string' &&
    typeof entry.score === 'number' &&
    isVerdict(entry.verdict)
  );
}

function normalizeEntry(raw: unknown): HistoryEntry | null {
  if (!isEntry(raw)) return null;
  const entry = raw as HistoryEntry;
  return {
    ...entry,
    inputKind: (entry.inputKind ?? 'MESSAGE') as InputKind,
    simulated: Boolean(entry.simulated),
    text: entry.text.slice(0, HISTORY_TEXT_LIMIT),
    preview: entry.preview.slice(0, HISTORY_PREVIEW_LIMIT),
    score: Math.max(0, Math.min(100, Math.round(entry.score))),
  };
}

export function makeHistoryPreview(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= HISTORY_PREVIEW_LIMIT) return flat;
  return `${flat.slice(0, HISTORY_PREVIEW_LIMIT - 1)}…`;
}

export function loadHistory(storage: StorageLike | null = getBrowserStorage()): HistoryEntry[] {
  const raw = readStorage(storage, HISTORY_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const entries: HistoryEntry[] = [];
    for (const item of parsed) {
      const entry = normalizeEntry(item);
      if (entry) entries.push(entry);
    }
    return entries.slice(0, HISTORY_LIMIT);
  } catch {
    return [];
  }
}

export function saveHistory(
  entries: HistoryEntry[],
  storage: StorageLike | null = getBrowserStorage(),
): boolean {
  return writeStorage(storage, HISTORY_KEY, JSON.stringify(entries.slice(0, HISTORY_LIMIT)));
}

export function addHistoryEntry(
  entries: HistoryEntry[],
  result: AnalysisResult,
  storage: StorageLike | null = getBrowserStorage(),
): HistoryEntry[] {
  const text = result.text.trim();
  if (!text) return entries;
  const entry: HistoryEntry = {
    id: result.id,
    createdAt: result.createdAt,
    inputKind: result.inputKind,
    text: text.slice(0, HISTORY_TEXT_LIMIT),
    preview: makeHistoryPreview(text),
    score: result.score,
    verdict: result.verdict,
    simulated: result.simulated,
  };
  const deduped = entries.filter((item) => item.text.trim() !== text);
  const next = [entry, ...deduped].slice(0, HISTORY_LIMIT);
  saveHistory(next, storage);
  return next;
}

export function clearHistory(storage: StorageLike | null = getBrowserStorage()): HistoryEntry[] {
  removeStorage(storage, HISTORY_KEY);
  return [];
}

export function removeHistoryEntry(
  entries: HistoryEntry[],
  id: string,
  createdAt: string,
  storage: StorageLike | null = getBrowserStorage(),
): HistoryEntry[] {
  const next = entries.filter((entry) => !(entry.id === id && entry.createdAt === createdAt));
  saveHistory(next, storage);
  return next;
}
