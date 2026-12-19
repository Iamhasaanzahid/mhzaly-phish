import { afterEach, describe, expect, it, vi } from 'vitest';
import { analyzeInput } from '../lib/analyze';
import { DEMO_INPUT, DEMO_OPTIONS } from '../lib/demo';
import {
  GRAPH_COLUMN_COUNT,
  GRAPH_WIDTH,
  buildEvidenceGraph,
  clipText,
  getHighlightPath,
} from '../lib/graph';
import { REPORT_PROVENANCE_TAGS, buildMarkdownReport, reportSafe } from '../lib/report';
import type { AnalysisResult } from '../lib/types';
import { mockOptions, nxdomainDns, rdapAge } from './helpers';

afterEach(() => {
  vi.unstubAllGlobals();
});

async function trapResult(): Promise<AnalysisResult> {
  const domain = 'jazzcash-verify-now.example';
  return analyzeInput(
    'Aap ka SIM block ho jayega. Abhi CNIC verify karein: http://jazzcash-verify-now.example/login',
    mockOptions({ dns: { [domain]: nxdomainDns(domain) } }),
  );
}

function nonEmptyLines(text: string): string[] {
  return text.split('\n').filter((line) => line.trim().length > 0);
}

function hasProvenanceTag(line: string): boolean {
  return REPORT_PROVENANCE_TAGS.some((tag) => line.includes(`[${tag}]`));
}

describe('evidence graph model', () => {
  it('lays out four columns with non-overlapping nodes inside the viewBox', async () => {
    const result = await trapResult();
    const graph = buildEvidenceGraph(result, 'roman');

    expect(GRAPH_COLUMN_COUNT).toBe(4);
    expect(graph.width).toBe(GRAPH_WIDTH);
    expect(graph.columns.map((column) => column.column)).toEqual([0, 1, 2, 3]);
    expect(graph.columns.map((column) => column.title)).toEqual([
      'Input',
      'Rules',
      'Live signals',
      'Verdict',
    ]);

    const input = graph.nodes.find((node) => node.id === graph.inputNodeId);
    const verdict = graph.nodes.find((node) => node.id === graph.verdictNodeId);
    expect(input?.column).toBe(0);
    expect(verdict?.column).toBe(3);
    expect(graph.nodes.filter((node) => node.column === 1).map((node) => node.ruleId)).toEqual([
      'PK-001',
      'PK-002',
      'COR-001',
    ]);
    expect(graph.nodes.filter((node) => node.column === 2).map((node) => node.ruleId)).toEqual([
      'DNS-001',
    ]);

    // Every node is inside the viewBox.
    for (const node of graph.nodes) {
      expect(node.x).toBeGreaterThanOrEqual(0);
      expect(node.y).toBeGreaterThanOrEqual(0);
      expect(node.x + node.width).toBeLessThanOrEqual(graph.width);
      expect(node.y + node.height).toBeLessThanOrEqual(graph.height);
      expect(node.ariaLabel.length).toBeGreaterThan(0);
    }

    // No two node rectangles overlap, including nodes in adjacent columns.
    for (let i = 0; i < graph.nodes.length; i += 1) {
      for (let j = i + 1; j < graph.nodes.length; j += 1) {
        const a = graph.nodes[i];
        const b = graph.nodes[j];
        const separate =
          a.x + a.width <= b.x ||
          b.x + b.width <= a.x ||
          a.y + a.height <= b.y ||
          b.y + b.height <= a.y;
        expect(separate, `${a.id} overlaps ${b.id}`).toBe(true);
      }
    }

    // Edges always move forward in column order and reference real nodes.
    const byId = new Map(graph.nodes.map((node) => [node.id, node]));
    for (const edge of graph.edges) {
      const from = byId.get(edge.from);
      const to = byId.get(edge.to);
      expect(from).toBeDefined();
      expect(to).toBeDefined();
      expect(from!.column).toBeLessThan(to!.column);
      expect(edge.d.startsWith('M ')).toBe(true);
      expect(edge.d).toContain('C ');
    }
  });

  it('highlights the full path for a clicked node (ancestors and descendants)', async () => {
    const result = await trapResult();
    const graph = buildEvidenceGraph(result, 'roman');
    const input = graph.nodes.find((node) => node.id === graph.inputNodeId)!;
    const verdict = graph.nodes.find((node) => node.id === graph.verdictNodeId)!;
    const ruleNode = graph.nodes.find((node) => node.ruleId === 'PK-001')!;
    const liveNode = graph.nodes.find((node) => node.ruleId === 'DNS-001')!;

    const inputPath = getHighlightPath(graph, input.id);
    expect(inputPath.nodes.size).toBe(graph.nodes.length);
    expect(inputPath.edges.size).toBe(graph.edges.length);

    const verdictPath = getHighlightPath(graph, verdict.id);
    expect(verdictPath.nodes.size).toBe(graph.nodes.length);
    expect(verdictPath.edges.size).toBe(graph.edges.length);

    for (const node of [ruleNode, liveNode]) {
      const path = getHighlightPath(graph, node.id);
      expect([...path.nodes].sort()).toEqual([input.id, node.id, verdict.id].sort());
      expect([...path.edges].sort()).toEqual(
        [`input->${node.id}`, `${node.id}->verdict`].sort(),
      );
    }

    expect(getHighlightPath(graph, 'missing-node').nodes.size).toBe(0);
    expect(getHighlightPath(graph, 'missing-node').edges.size).toBe(0);
  });

  it('connects input directly to verdict when no finding nodes exist', () => {
    const emptyResult: AnalysisResult = {
      id: 'empty-graph',
      createdAt: '2026-01-01T00:00:00.000Z',
      inputKind: 'MESSAGE',
      text: 'hello',
      inputBytes: 5,
      truncated: false,
      score: 0,
      rawScore: 0,
      verdict: 'SAFE',
      findings: [],
      scoringFindings: [],
      reasons: [],
      advice: { roman: 'a', en: 'a', ur: 'a' },
      headline: { roman: 'h', en: 'h', ur: 'h' },
      indicators: [],
      dns: [],
      rdap: [],
      simulated: false,
      provenance: 'RULE MATCH',
    };
    const graph = buildEvidenceGraph(emptyResult, 'roman');
    expect(graph.nodes).toHaveLength(2);
    expect(graph.edges).toHaveLength(1);
    expect(graph.edges[0]?.from).toBe('input');
    expect(graph.edges[0]?.to).toBe('verdict');
  });

  it('defangs and clips graph text so long URLs cannot overflow nodes', async () => {
    const result = await trapResult();
    const graph = buildEvidenceGraph(result, 'roman');
    const joined = graph.nodes.map((node) => `${node.title} ${node.sub} ${node.ariaLabel}`).join(' ');
    expect(joined).not.toMatch(/https?:\/\//);
    expect(joined).not.toContain('jazzcash-verify-now.example');
    expect(joined).toContain('[.]');

    expect(clipText('https://evil.example/a'.repeat(20), 40).length).toBeLessThanOrEqual(40);
    expect(clipText('short text', 40)).toBe('short text');
  });
});

describe('Markdown report', () => {
  it('defangs indicators and tags every non-empty line with provenance', async () => {
    const result = await trapResult();
    const report = buildMarkdownReport(result, 'roman');
    const lines = nonEmptyLines(report);

    expect(lines.length).toBeGreaterThan(10);
    for (const line of lines) {
      expect(hasProvenanceTag(line), `missing provenance tag: ${line}`).toBe(true);
    }

    expect(report).toContain('DANGEROUS');
    expect(report).toContain('80/100');
    expect(report).toContain('PK-001');
    expect(report).toContain('NXDOMAIN');
    expect(report).toContain('jazzcash-verify-now[.]example');
    expect(report).toContain('hxxp[:]//');
    expect(report).not.toContain('jazzcash-verify-now.example');
    expect(report).not.toMatch(/https?:\/\//);

    // Findings with live DNS are tagged LIVE SIGNAL; rule findings stay RULE MATCH.
    const pkLine = lines.find((line) => line.includes('PK-001'));
    expect(pkLine).toContain('[RULE MATCH]');
    const dnsLine = lines.find((line) => line.includes('NXDOMAIN'));
    expect(dnsLine).toContain('[LIVE SIGNAL]');
  });

  it('tags simulated demo reports entirely SIMULATED, including DNS and RDAP', async () => {
    const fetchSpy = vi.fn(() => {
      throw new Error('network must not be used');
    });
    vi.stubGlobal('fetch', fetchSpy);

    const result = await analyzeInput(DEMO_INPUT, DEMO_OPTIONS);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result.simulated).toBe(true);
    expect(result.verdict).toBe('DANGEROUS');
    expect(result.score).toBe(80);
    expect(result.findings.map((finding) => finding.ruleId)).toEqual([
      'PK-001',
      'PK-002',
      'DNS-001',
      'COR-001',
    ]);
    expect(result.findings.every((finding) => finding.provenance === 'SIMULATED')).toBe(true);

    const report = buildMarkdownReport(result, 'roman');
    for (const line of nonEmptyLines(report)) {
      expect(line).toContain('[SIMULATED]');
    }
    expect(report).toContain('Simulated demo');
    expect(report).not.toMatch(/https?:\/\//);
    expect(report).not.toContain('Aap ka SIM block'); // no raw input leak in report body

    const graph = buildEvidenceGraph(result, 'roman');
    expect(graph.nodes.every((node) => node.provenance === 'SIMULATED')).toBe(true);
    expect(graph.nodes.filter((node) => node.column === 2)).toHaveLength(0);
    expect(graph.nodes.map((node) => node.ariaLabel).join(' ')).not.toContain('LIVE SIGNAL');
    expect(graph.nodes.map((node) => node.label).join(' ')).not.toContain('http');
  });

  it('localises content and handles RDAP, truncation and angle brackets', async () => {
    const base = await analyzeInput(
      'http://user:pass@192.0.2.10/login',
      mockOptions({
        rdap: {
          '192.0.2.10': rdapAge('192.0.2.10', 5),
        },
      }),
    );
    const result: AnalysisResult = {
      ...base,
      truncated: true,
      text: `${base.text} <script>alert(1)</script>`,
      rdap: [
        {
          domain: 'fresh.example',
          status: 'ok',
          ageDays: 5,
          registeredAt: '2026-12-10T00:00:00Z',
        },
        {
          domain: 'unknown.example',
          status: 'not_available',
          error: 'RDAP not available for this TLD',
        },
      ],
    };

    const english = buildMarkdownReport(result, 'english');
    expect(english).toContain('Never give your OTP');
    expect(english).toContain('fresh[.]example registered 5 day(s) ago');
    expect(english).toContain('unknown[.]example not_available');
    expect(english).toContain('truncated');
    expect(english).not.toContain('<script>');
    expect(english).not.toMatch(/https?:\/\//);

    const urdu = buildMarkdownReport(result, 'urdu');
    expect(urdu).toContain('OTP، PIN، شناختی کارڈ');
    for (const line of nonEmptyLines(urdu)) {
      expect(hasProvenanceTag(line)).toBe(true);
    }

    expect(reportSafe('visit https://evil.example/<x>')).toBe('visit hxxps[:]//evil[.]example/‹x›');
  });
});
