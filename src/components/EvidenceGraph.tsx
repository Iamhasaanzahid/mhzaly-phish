import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { AnalysisResult, Language } from '../lib/types';
import type { UiStrings } from '../lib/i18n';
import { buildEvidenceGraph, getHighlightPath, type GraphNode } from '../lib/graph';
import { PROVENANCE_COLOR } from '../lib/provenance';
import { RefreshIcon } from './Icons';

const MIN_ZOOM = 0.6;
const MAX_ZOOM = 2;
const ZOOM_STEP = 0.25;

interface EvidenceGraphProps {
  result: AnalysisResult;
  lang: Language;
  ui: UiStrings;
}

function roundZoom(value: number): number {
  return Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value)) * 100) / 100;
}

export function EvidenceGraph({ result, lang, ui }: EvidenceGraphProps) {
  const model = useMemo(() => buildEvidenceGraph(result, lang), [result, lang]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    panX: number;
    panY: number;
  } | null>(null);
  const urdu = lang === 'urdu';

  // A new result resets selection, zoom and pan.
  useEffect(() => {
    setSelectedId(null);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    dragRef.current = null;
  }, [result.id]);

  const highlight = useMemo(
    () => (selectedId ? getHighlightPath(model, selectedId) : null),
    [model, selectedId],
  );

  const toggleNode = (nodeId: string) => {
    setSelectedId((current) => (current === nodeId ? null : nodeId));
  };

  const handleNodeKeyDown = (event: KeyboardEvent<SVGGElement>, nodeId: string) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      toggleNode(nodeId);
    }
  };

  const handlePointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const target = event.target as Element | null;
    if (target && typeof target.closest === 'function' && target.closest('[data-node-id]')) {
      return;
    }
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      panX: pan.x,
      panY: pan.y,
    };
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // jsdom and older browsers may not implement pointer capture.
    }
  };

  const handlePointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const scaleX = rect.width > 0 ? model.width / rect.width : 1;
    const scaleY = rect.height > 0 ? model.height / rect.height : 1;
    setPan({
      x: drag.panX + (event.clientX - drag.startX) * scaleX,
      y: drag.panY + (event.clientY - drag.startY) * scaleY,
    });
  };

  const endDrag = (event: PointerEvent<SVGSVGElement>) => {
    if (dragRef.current && event.pointerId === dragRef.current.pointerId) {
      dragRef.current = null;
    }
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    dragRef.current = null;
  };

  // Transparent hit areas keep every node at least ~44 CSS px tall at the
  // narrowest tested viewport without changing the visual node rectangles.
  const hitHeight = Math.min(200, model.height);
  const hitTop = (node: GraphNode) =>
    Math.max(0, Math.min(node.y - (hitHeight - node.height) / 2, model.height - hitHeight));

  const renderNode = (node: GraphNode) => {
    const isSelected = selectedId === node.id;
    const isOnPath = !highlight || highlight.nodes.has(node.id);
    const dimmed = Boolean(highlight) && !isOnPath;
    const stroke = isSelected || (highlight && isOnPath) ? '#00F0FF' : node.color;
    const strokeOpacity = isSelected || (highlight && isOnPath) ? 0.9 : 0.35;
    const labelId = `graph-${node.id}-label`;
    const provenanceId = `graph-${node.id}-provenance`;
    const titleId = `graph-${node.id}-title`;
    const subId = `graph-${node.id}-sub`;
    return (
      <g
        key={node.id}
        data-node-id={node.id}
        data-rule-id={node.ruleId}
        data-highlighted={isOnPath && highlight ? 'true' : undefined}
        role="button"
        tabIndex={0}
        aria-labelledby={`${labelId} ${provenanceId} ${titleId} ${subId}`}
        aria-pressed={isSelected}
        className="graph-node focus-ring"
        style={{ cursor: 'pointer', opacity: dimmed ? 0.4 : 1 }}
        onClick={() => toggleNode(node.id)}
        onKeyDown={(event) => handleNodeKeyDown(event, node.id)}
      >
        <rect
          className="graph-node-hit"
          x={node.x}
          y={hitTop(node)}
          width={node.width}
          height={hitHeight}
          fill="transparent"
          aria-hidden="true"
        />
        <rect
          className="graph-node-body"
          x={node.x}
          y={node.y}
          width={node.width}
          height={node.height}
          rx={12}
          fill="#0B111E"
          stroke={stroke}
          strokeOpacity={strokeOpacity}
          strokeWidth={isSelected ? 2 : 1.2}
        />
        <circle cx={node.x + 13} cy={node.y + 16} r={3} fill={node.color} aria-hidden="true" />
        <text
          id={labelId}
          x={node.x + 22}
          y={node.y + 19}
          className="mono"
          fontSize="8.5"
          fill={node.color}
          letterSpacing="0.06em"
        >
          {node.label}{' '}
        </text>
        <text
          id={provenanceId}
          x={node.x + node.width - 10}
          y={node.y + 18}
          textAnchor="end"
          className="mono"
          fontSize="7"
          fill={PROVENANCE_COLOR[node.provenance]}
          letterSpacing="0.06em"
        >
          {node.provenance}{' '}
        </text>
        <text
          id={titleId}
          x={node.x + 14}
          y={node.y + 40}
          fontSize="11"
          fontWeight="600"
          fill="#E7F1FB"
        >
          {node.title}{' '}
        </text>
        <text
          id={subId}
          x={node.x + 14}
          y={node.y + 57}
          className="mono"
          fontSize="8.5"
          fill="#9FB1C8"
        >
          {node.sub}
        </text>
      </g>
    );
  };

  return (
    <div dir="ltr">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4
            className={`font-mono text-[9px] uppercase tracking-[0.16em] text-muted ${
              urdu ? 'font-urdu text-[11px] tracking-normal' : ''
            }`}
          >
            {ui.graphHeading}
          </h4>
          <p
            className={`mt-1 text-[10px] leading-relaxed text-muted ${
              urdu ? 'font-urdu leading-loose' : ''
            }`}
          >
            {ui.graphHint}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1" role="group" aria-label={ui.graphHeading}>
          <button
            type="button"
            onClick={() => setZoom((value) => roundZoom(value - ZOOM_STEP))}
            disabled={zoom <= MIN_ZOOM}
            aria-label={ui.zoomOut}
            title={ui.zoomOut}
            className="focus-ring mono inline-flex h-11 w-11 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-base text-mist transition-colors hover:border-accent/40 hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
          >
            −
          </button>
          <span
            className="mono w-11 text-center text-[10px] tabular text-mist"
            data-testid="graph-zoom"
            aria-live="polite"
          >
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((value) => roundZoom(value + ZOOM_STEP))}
            disabled={zoom >= MAX_ZOOM}
            aria-label={ui.zoomIn}
            title={ui.zoomIn}
            className="focus-ring mono inline-flex h-11 w-11 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-base text-mist transition-colors hover:border-accent/40 hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
          >
            +
          </button>
          <button
            type="button"
            onClick={resetView}
            aria-label={ui.resetZoom}
            title={ui.resetZoom}
            className="focus-ring inline-flex h-11 w-11 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-mist transition-colors hover:border-accent/40 hover:text-accent"
          >
            <RefreshIcon size={14} />
          </button>
        </div>
      </div>

      <div className="mt-2.5 overflow-hidden rounded-xl border border-white/[0.07] bg-ink/70">
        <svg
          viewBox={`0 0 ${model.width} ${model.height}`}
          role="group"
          aria-label={ui.graphAria}
          className="block w-full touch-pan-y select-none"
          data-testid="evidence-graph"
          data-zoom={zoom}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <g transform={`translate(${pan.x} ${pan.y}) scale(${zoom})`} data-testid="graph-viewport">
            {model.columns.map((column) => (
              <text
                key={column.column}
                x={column.x + 2}
                y={18}
                className="mono"
                fontSize="8"
                fill="#7D90A8"
                letterSpacing="0.14em"
              >
                {column.title.toUpperCase()}
              </text>
            ))}
            {model.edges.map((edge) => {
              const active = !highlight || highlight.edges.has(edge.id);
              const strong = Boolean(highlight && highlight.edges.has(edge.id));
              return (
                <path
                  key={edge.id}
                  data-edge-id={edge.id}
                  data-highlighted={strong ? 'true' : undefined}
                  d={edge.d}
                  fill="none"
                  stroke={strong ? '#00F0FF' : 'rgba(148, 163, 184, 0.55)'}
                  strokeWidth={strong ? 2.4 : 1.2}
                  strokeOpacity={active ? 1 : 0.25}
                  className="graph-edge"
                />
              );
            })}
            {model.nodes.map(renderNode)}
          </g>
        </svg>
      </div>
    </div>
  );
}
