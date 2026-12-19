import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { EvidenceGraph } from '../components/EvidenceGraph';
import { analyzeInput } from '../lib/analyze';
import { getUi } from '../lib/i18n';
import { mockOptions, nxdomainDns } from './helpers';

// jsdom has no PointerEvent; provide a minimal MouseEvent-based polyfill so
// pan gestures can be exercised the same way a browser dispatches them.
if (typeof window.PointerEvent !== 'function') {
  class TestPointerEvent extends MouseEvent {
    pointerId: number;
    pointerType: string;
    constructor(type: string, params: PointerEventInit = {}) {
      super(type, params);
      this.pointerId = params.pointerId ?? 0;
      this.pointerType = params.pointerType ?? 'mouse';
    }
  }
  Object.defineProperty(window, 'PointerEvent', {
    value: TestPointerEvent,
    configurable: true,
    writable: true,
  });
}

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.dir = 'ltr';
  document.documentElement.lang = 'en';
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function trapResult() {
  const domain = 'jazzcash-verify-now.example';
  return analyzeInput(
    'Aap ka SIM block ho jayega. Abhi CNIC verify karein: http://jazzcash-verify-now.example/login',
    mockOptions({ dns: { [domain]: nxdomainDns(domain) } }),
  );
}

describe('EvidenceGraph component', () => {
  it('renders four columns, clickable nodes, path highlight and keyboard toggle', async () => {
    const result = await trapResult();
    const { container } = render(
      <EvidenceGraph result={result} lang="roman" ui={getUi('roman')} />,
    );
    const svg = screen.getByTestId('evidence-graph');
    expect(svg).toHaveAttribute('role', 'group');
    expect(screen.getByText('INPUT')).toBeInTheDocument();
    expect(screen.getByText('RULES')).toBeInTheDocument();
    expect(screen.getByText('LIVE SIGNALS')).toBeInTheDocument();
    expect(screen.getByText('VERDICT')).toBeInTheDocument();

    const pkNode = container.querySelector('[data-rule-id="PK-001"]') as SVGGElement;
    const verdictNode = container.querySelector('[data-node-id="verdict"]') as SVGGElement;
    const inputNode = container.querySelector('[data-node-id="input"]') as SVGGElement;
    const otherNode = container.querySelector('[data-rule-id="PK-002"]') as SVGGElement;
    expect(pkNode).toBeTruthy();
    expect(pkNode).toHaveAttribute('aria-pressed', 'false');
    // Every node is named from its visible SVG text (label-in-name) and has
    // a transparent hit area tall enough for the 44 px touch target.
    for (const node of container.querySelectorAll('[data-node-id]')) {
      const ids = (node.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
      expect(ids.length).toBeGreaterThan(0);
      const name = ids
        .map((id) => container.querySelector(`#${id}`)?.textContent ?? '')
        .join(' ');
      expect(name.trim().length).toBeGreaterThan(0);
      expect(node.getAttribute('aria-label')).toBeNull();
      const texts = [...node.querySelectorAll('text')];
      // Every visible segment except the last must end with whitespace so axe's
      // visible-text extraction keeps word boundaries matching the accessible name.
      for (const text of texts.slice(0, -1)) {
        expect(text.textContent?.endsWith(' ')).toBe(true);
      }
      const hit = node.querySelector('.graph-node-hit');
      expect(Number(hit?.getAttribute('height'))).toBeGreaterThanOrEqual(180);
    }

    fireEvent.click(pkNode);
    expect(pkNode).toHaveAttribute('aria-pressed', 'true');
    expect(pkNode).toHaveAttribute('data-highlighted', 'true');
    expect(inputNode).toHaveAttribute('data-highlighted', 'true');
    expect(verdictNode).toHaveAttribute('data-highlighted', 'true');
    expect(otherNode).not.toHaveAttribute('data-highlighted');
    expect(otherNode.style.opacity).toBe('0.4');
    expect(
      container.querySelector('[data-edge-id="input->finding-F-01"]'),
    ).toHaveAttribute('data-highlighted', 'true');
    expect(
      container.querySelector('[data-edge-id="finding-F-01->verdict"]'),
    ).toHaveAttribute('data-highlighted', 'true');
    expect(
      container.querySelector('[data-edge-id="input->finding-F-02"]'),
    ).not.toHaveAttribute('data-highlighted');

    // Clicking the same node clears the selection and restores all nodes.
    fireEvent.click(pkNode);
    expect(pkNode).toHaveAttribute('aria-pressed', 'false');
    expect(otherNode.style.opacity).toBe('1');

    // Keyboard Enter selects; Space toggles back.
    fireEvent.keyDown(otherNode, { key: 'Enter' });
    expect(otherNode).toHaveAttribute('aria-pressed', 'true');
    fireEvent.keyDown(otherNode, { key: ' ' });
    expect(otherNode).toHaveAttribute('aria-pressed', 'false');

    // Clicking verdict highlights the whole graph.
    fireEvent.click(verdictNode);
    expect(otherNode).toHaveAttribute('data-highlighted', 'true');
    expect(otherNode.style.opacity).toBe('1');
  });

  it('zooms with 44px buttons, clamps the range, resets and pans', async () => {
    const result = await trapResult();
    const { container } = render(
      <EvidenceGraph result={result} lang="roman" ui={getUi('roman')} />,
    );
    const svg = screen.getByTestId('evidence-graph');
    const viewport = screen.getByTestId('graph-viewport');
    const zoomIn = screen.getByRole('button', { name: 'Zoom in' });
    const zoomOut = screen.getByRole('button', { name: 'Zoom out' });
    const reset = screen.getByRole('button', { name: 'Reset view' });

    expect(screen.getByTestId('graph-zoom')).toHaveTextContent('100%');
    expect(viewport.getAttribute('transform')).toBe('translate(0 0) scale(1)');

    fireEvent.click(zoomIn);
    expect(svg).toHaveAttribute('data-zoom', '1.25');
    expect(screen.getByTestId('graph-zoom')).toHaveTextContent('125%');
    expect(viewport.getAttribute('transform')).toContain('scale(1.25)');

    for (let i = 0; i < 10; i += 1) fireEvent.click(zoomIn);
    expect(svg).toHaveAttribute('data-zoom', '2');
    expect(zoomIn).toBeDisabled();

    for (let i = 0; i < 20; i += 1) fireEvent.click(zoomOut);
    expect(svg).toHaveAttribute('data-zoom', '0.6');
    expect(zoomOut).toBeDisabled();

    // Drag to pan on the SVG background (not on a node).
    fireEvent.pointerDown(svg, { pointerId: 1, clientX: 100, clientY: 100 });
    fireEvent.pointerMove(svg, { pointerId: 1, clientX: 140, clientY: 120 });
    fireEvent.pointerUp(svg, { pointerId: 1, clientX: 140, clientY: 120 });
    expect(viewport.getAttribute('transform')).toBe('translate(40 20) scale(0.6)');

    fireEvent.click(reset);
    expect(svg).toHaveAttribute('data-zoom', '1');
    expect(screen.getByTestId('graph-zoom')).toHaveTextContent('100%');
    expect(viewport.getAttribute('transform')).toBe('translate(0 0) scale(1)');

    // Buttons meet the 44px target size.
    for (const button of [zoomIn, zoomOut, reset]) {
      expect(button.className).toContain('h-11');
      expect(button.className).toContain('w-11');
    }
    // No pointer drag target persists after reset.
    expect(container.querySelector('[data-testid="graph-viewport"]')?.getAttribute('transform')).toBe(
      'translate(0 0) scale(1)',
    );
  });

  it('appears inside the lazy evidence panel with a Markdown report copy button', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => {
        throw new Error('demo must be offline');
      }),
    );
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Show me a trap/i }));
    await screen.findByRole('status');
    fireEvent.click(screen.getByRole('button', { name: /Show evidence/i }));
    expect(await screen.findByText('Evidence graph')).toBeInTheDocument();
    expect(screen.getByText(/Node par click karein to uska poora raasta highlight hoga/)).toBeInTheDocument();
    expect(screen.getByTestId('evidence-graph')).toBeInTheDocument();
    const reportButton = screen.getByRole('button', { name: /Copy Markdown report/i });
    expect(reportButton).toBeInTheDocument();
    const status = screen.getByRole('status');
    expect(within(status).getAllByText('DANGEROUS').length).toBeGreaterThan(0);
  });
});
