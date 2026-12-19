import { CATEGORY_COLORS, VERDICT_META } from './copy';
import { defangText } from './defang';
import { getUi, localized } from './i18n';
import type { AnalysisResult, Finding, Language, Provenance, RuleId } from './types';

/** Four fixed columns: input -> deterministic rules -> live signals -> verdict. */
export type GraphColumn = 0 | 1 | 2 | 3;
export const GRAPH_COLUMN_COUNT = 4;

export const GRAPH_NODE_WIDTH = 212;
export const GRAPH_NODE_HEIGHT = 76;
export const GRAPH_INPUT_HEIGHT = 94;
export const GRAPH_VERDICT_HEIGHT = 104;
export const GRAPH_COLUMN_GAP = 34;
export const GRAPH_ROW_GAP = 14;
export const GRAPH_PADDING_X = 18;
export const GRAPH_HEADER_HEIGHT = 58;
export const GRAPH_PADDING_BOTTOM = 18;
export const GRAPH_WIDTH =
  GRAPH_PADDING_X * 2 +
  GRAPH_NODE_WIDTH * GRAPH_COLUMN_COUNT +
  GRAPH_COLUMN_GAP * (GRAPH_COLUMN_COUNT - 1);

export interface GraphNode {
  id: string;
  column: GraphColumn;
  row: number;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Short mono label, e.g. INPUT / PK-001 / VERDICT. */
  label: string;
  /** Main node text (already defanged and shortened for the SVG). */
  title: string;
  /** Evidence / preview line (already defanged and shortened for the SVG). */
  sub: string;
  /** Full accessible text (defanged, not truncated). */
  ariaLabel: string;
  provenance: Provenance;
  color: string;
  findingId?: string;
  ruleId?: RuleId;
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  kind: 'input' | 'verdict';
  /** SVG cubic-bezier path in viewBox units. */
  d: string;
}

export interface GraphColumnMeta {
  column: GraphColumn;
  x: number;
  width: number;
  title: string;
}

export interface GraphModel {
  width: number;
  height: number;
  columns: GraphColumnMeta[];
  nodes: GraphNode[];
  edges: GraphEdge[];
  inputNodeId: string;
  verdictNodeId: string;
}

export interface GraphHighlight {
  nodes: Set<string>;
  edges: Set<string>;
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** Defang, collapse whitespace and clip to a fixed character count for SVG. */
export function clipText(text: string, max: number): string {
  const clean = oneLine(defangText(text));
  if (clean.length <= max) return clean;
  return `${clean.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

function columnTitle(ui: ReturnType<typeof getUi>, column: GraphColumn): string {
  switch (column) {
    case 0:
      return ui.graphColInput;
    case 1:
      return ui.graphColRules;
    case 2:
      return ui.graphColLive;
    case 3:
      return ui.graphColVerdict;
  }
}

function edgePath(from: GraphNode, to: GraphNode): string {
  const x1 = from.x + from.width;
  const y1 = from.y + from.height / 2;
  const x2 = to.x;
  const y2 = to.y + to.height / 2;
  const bend = Math.max(24, (x2 - x1) * 0.5);
  return `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`;
}

function findingNode(
  finding: Finding,
  column: GraphColumn,
  row: number,
  y: number,
): GraphNode {
  const title = clipText(finding.title, 28);
  const evidence = clipText(finding.evidence, 33);
  const fullTitle = oneLine(finding.title);
  return {
    id: `finding-${finding.id}`,
    column,
    row,
    x: GRAPH_PADDING_X + column * (GRAPH_NODE_WIDTH + GRAPH_COLUMN_GAP),
    y,
    width: GRAPH_NODE_WIDTH,
    height: GRAPH_NODE_HEIGHT,
    label: finding.ruleId,
    title,
    sub: evidence,
    ariaLabel: `${finding.ruleId}: ${fullTitle}. ${oneLine(defangText(finding.evidence))}. ${finding.provenance} +${finding.points} pts.`,
    provenance: finding.provenance,
    color: CATEGORY_COLORS[finding.category],
    findingId: finding.id,
    ruleId: finding.ruleId,
  };
}

/**
 * Build a deterministic four-column evidence graph from an analysis result.
 * Every node gets a non-overlapping rectangle inside the viewBox; every edge
 * connects an earlier column to a later one.
 */
export function buildEvidenceGraph(result: AnalysisResult, lang: Language): GraphModel {
  const ui = getUi(lang);
  const nodeX = (column: GraphColumn) =>
    GRAPH_PADDING_X + column * (GRAPH_NODE_WIDTH + GRAPH_COLUMN_GAP);

  const inputPreview = clipText(result.text, 33);
  const inputProvenance: Provenance = result.provenance;
  const inputNode: GraphNode = {
    id: 'input',
    column: 0,
    row: 0,
    x: nodeX(0),
    y: GRAPH_HEADER_HEIGHT,
    width: GRAPH_NODE_WIDTH,
    height: GRAPH_INPUT_HEIGHT,
    label: `INPUT · ${result.inputKind}`,
    title: result.inputKind,
    sub: inputPreview || '—',
    ariaLabel: `${ui.graphColInput}: ${result.inputKind}. ${inputPreview}. ${inputProvenance}`,
    provenance: inputProvenance,
    color: '#00F0FF',
  };

  // Use the displayed provenance so simulated demo findings are never shown
  // as live signals. Real runs keep their raw origin-based placement.
  const liveFindings = result.findings.filter((finding) => finding.provenance === 'LIVE SIGNAL');
  const ruleFindings = result.findings.filter((finding) => finding.provenance !== 'LIVE SIGNAL');
  const nodes: GraphNode[] = [inputNode];

  let cursorY = GRAPH_HEADER_HEIGHT;
  ruleFindings.forEach((finding, index) => {
    nodes.push(findingNode(finding, 1, index, cursorY));
    cursorY += GRAPH_NODE_HEIGHT + GRAPH_ROW_GAP;
  });

  cursorY = GRAPH_HEADER_HEIGHT;
  liveFindings.forEach((finding, index) => {
    nodes.push(findingNode(finding, 2, index, cursorY));
    cursorY += GRAPH_NODE_HEIGHT + GRAPH_ROW_GAP;
  });

  const verdictMeta = VERDICT_META[result.verdict];
  const primaryHeadline = localized(result.headline, lang);
  const verdictNode: GraphNode = {
    id: 'verdict',
    column: 3,
    row: 0,
    x: nodeX(3),
    y: GRAPH_HEADER_HEIGHT,
    width: GRAPH_NODE_WIDTH,
    height: GRAPH_VERDICT_HEIGHT,
    label: `VERDICT · ${result.score}/100`,
    title: result.verdict,
    sub: `${result.score}/100`,
    ariaLabel: `${ui.graphColVerdict}: ${result.verdict}, ${result.score}/100. ${primaryHeadline}. ${result.provenance}`,
    provenance: result.provenance,
    color: verdictMeta.color,
  };
  nodes.push(verdictNode);

  const findingNodes = nodes.filter((node) => node.id !== 'input' && node.id !== 'verdict');
  const edges: GraphEdge[] = [];
  if (findingNodes.length === 0) {
    edges.push({
      id: 'input->verdict',
      from: inputNode.id,
      to: verdictNode.id,
      kind: 'verdict',
      d: edgePath(inputNode, verdictNode),
    });
  } else {
    for (const node of findingNodes) {
      edges.push({
        id: `input->${node.id}`,
        from: inputNode.id,
        to: node.id,
        kind: 'input',
        d: edgePath(inputNode, node),
      });
      edges.push({
        id: `${node.id}->verdict`,
        from: node.id,
        to: verdictNode.id,
        kind: 'verdict',
        d: edgePath(node, verdictNode),
      });
    }
  }

  const maxBottom = nodes.reduce((max, node) => Math.max(max, node.y + node.height), 0);
  const height = Math.ceil(maxBottom + GRAPH_PADDING_BOTTOM);
  const columns: GraphColumnMeta[] = ([0, 1, 2, 3] as GraphColumn[]).map((column) => ({
    column,
    x: nodeX(column),
    width: GRAPH_NODE_WIDTH,
    title: columnTitle(ui, column),
  }));

  return {
    width: GRAPH_WIDTH,
    height,
    columns,
    nodes,
    edges,
    inputNodeId: inputNode.id,
    verdictNodeId: verdictNode.id,
  };
}

/**
 * Highlight the full directed path through a clicked node: all ancestors and
 * all descendants. Input highlights the whole graph; a rule/live node
 * highlights input -> node -> verdict; verdict highlights every finding.
 */
export function getHighlightPath(model: GraphModel, nodeId: string): GraphHighlight {
  const nodes = new Set<string>();
  const edges = new Set<string>();
  if (!model.nodes.some((node) => node.id === nodeId)) return { nodes, edges };
  nodes.add(nodeId);

  const incoming = new Map<string, GraphEdge[]>();
  const outgoing = new Map<string, GraphEdge[]>();
  for (const edge of model.edges) {
    const outs = outgoing.get(edge.from) ?? [];
    outs.push(edge);
    outgoing.set(edge.from, outs);
    const ins = incoming.get(edge.to) ?? [];
    ins.push(edge);
    incoming.set(edge.to, ins);
  }

  const visitAncestors = (id: string, seen: Set<string>) => {
    for (const edge of incoming.get(id) ?? []) {
      edges.add(edge.id);
      nodes.add(edge.from);
      if (!seen.has(edge.from)) {
        seen.add(edge.from);
        visitAncestors(edge.from, seen);
      }
    }
  };
  const visitDescendants = (id: string, seen: Set<string>) => {
    for (const edge of outgoing.get(id) ?? []) {
      edges.add(edge.id);
      nodes.add(edge.to);
      if (!seen.has(edge.to)) {
        seen.add(edge.to);
        visitDescendants(edge.to, seen);
      }
    }
  };

  const seen = new Set<string>([nodeId]);
  visitAncestors(nodeId, seen);
  visitDescendants(nodeId, new Set(seen));
  return { nodes, edges };
}
