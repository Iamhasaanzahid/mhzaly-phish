import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HistoryView } from '../components/HistoryView';
import {
  HISTORY_KEY,
  loadHistory,
  removeHistoryEntry,
  saveHistory,
  type HistoryEntry,
} from '../lib/history';
import { getUi } from '../lib/i18n';

function entry(overrides: Partial<HistoryEntry> = {}): HistoryEntry {
  return {
    id: 'res-1',
    createdAt: '2026-12-18T18:00:00.000Z',
    inputKind: 'MESSAGE',
    text: 'Turant verify karein http://jazzcash-verify-now.example/login',
    preview: 'Turant verify karein http://jazzcash-verify-now.example/login',
    score: 80,
    verdict: 'DANGEROUS',
    simulated: false,
    ...overrides,
  };
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe('Desktop and mobile app polish', () => {
  it('removes one history entry by id + createdAt and persists the rest', () => {
    const first = entry();
    const second = entry({
      id: 'res-2',
      createdAt: '2026-12-18T18:05:00.000Z',
      text: 'Salam, kal milte hain',
      preview: 'Salam, kal milte hain',
      score: 5,
      verdict: 'SAFE',
    });
    saveHistory([first, second]);
    expect(loadHistory()).toHaveLength(2);

    const next = removeHistoryEntry(loadHistory(), first.id, first.createdAt);
    expect(next).toEqual([second]);
    expect(loadHistory()).toEqual([second]);
    expect(window.localStorage.getItem(HISTORY_KEY)).toContain('res-2');
    expect(window.localStorage.getItem(HISTORY_KEY)).not.toContain('res-1');

    // Unknown entries are a no-op.
    expect(removeHistoryEntry(next, 'missing', 'nope')).toEqual([second]);
  });

  it('offers per-entry remove beside re-check and lays history out in a responsive grid', () => {
    const first = entry();
    const second = entry({
      id: 'res-2',
      createdAt: '2026-12-18T18:05:00.000Z',
      text: 'Salam',
      preview: 'Salam',
      score: 5,
      verdict: 'SAFE',
    });
    const onRecheck = vi.fn();
    const onRemove = vi.fn();
    const onClear = vi.fn();
    const ui = getUi('roman');
    render(
      <HistoryView
        entries={[first, second]}
        lang="roman"
        ui={ui}
        onRecheck={onRecheck}
        onRemove={onRemove}
        onClear={onClear}
      />,
    );

    const list = screen.getByRole('list');
    expect(list.className).toContain('sm:grid-cols-2');
    expect(list.className).toContain('xl:grid-cols-3');

    const removeButtons = screen.getAllByRole('button', { name: new RegExp(`^${ui.removeEntry}`) });
    expect(removeButtons).toHaveLength(2);
    fireEvent.click(removeButtons[0]);
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(onRemove).toHaveBeenCalledWith(first);
    expect(onRecheck).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText(first.preview).closest('button') as HTMLButtonElement);
    expect(onRecheck).toHaveBeenCalledWith(first);
  });
});
