import { useState, useMemo, useRef, useCallback } from 'react';
import type { ParsedData } from '../utils/setOperations';
import type { DragEvent as ReactDragEvent } from 'react';
import { computeExclusiveIntersection, SET_COLORS } from '../utils/setOperations';
import { ExportButtons } from './ExportButtons.tsx';

interface Props {
  data: ParsedData;
  dark: boolean;
}

interface EllipseShape {
  name: string;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rotation: number; // degrees
  color: string;
}

interface VennRegion {
  mask: number;
  label: string;
  sets: string[];
  count: number;
  x: number;
  y: number;
}

type LayoutMode = 'standard' | 'edwards';

// Check if point is inside a (possibly rotated) ellipse
function insideEllipse(px: number, py: number, e: EllipseShape): boolean {
  const rad = -e.rotation * (Math.PI / 180);
  const dx = px - e.cx;
  const dy = py - e.cy;
  const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
  const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
  return (lx / e.rx) ** 2 + (ly / e.ry) ** 2 <= 1;
}

// Normalized distance from boundary: positive inside, negative outside, 0 on boundary
function ellipseNormDist(px: number, py: number, e: EllipseShape): number {
  const rad = -e.rotation * (Math.PI / 180);
  const dx = px - e.cx;
  const dy = py - e.cy;
  const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
  const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
  return 1 - Math.sqrt((lx / e.rx) ** 2 + (ly / e.ry) ** 2);
}

// Edwards layout: rotated ellipses for 4-6 sets (the current default)
function getEdwardsLayout(setNames: string[], vcx: number, vcy: number): EllipseShape[] {
  const n = setNames.length;

  if (n === 2) {
    const sep = 82;
    return [
      { name: setNames[0], cx: vcx - sep, cy: vcy, rx: 150, ry: 150, rotation: 0, color: SET_COLORS[0] },
      { name: setNames[1], cx: vcx + sep, cy: vcy, rx: 150, ry: 150, rotation: 0, color: SET_COLORS[1] },
    ];
  }

  if (n === 3) {
    const sep = 78;
    return setNames.map((name, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 3;
      return {
        name,
        cx: vcx + Math.cos(a) * sep,
        cy: vcy + Math.sin(a) * sep,
        rx: 145, ry: 145, rotation: 0,
        color: SET_COLORS[i],
      };
    });
  }

  if (n === 4) {
    // 4 rotated ellipses — the classic Edwards layout
    const d = 32;
    const configs = [
      { dx: -d, dy: -d * 0.55, rot: 45 },
      { dx: d, dy: -d * 0.55, rot: 135 },
      { dx: -d * 0.7, dy: d * 0.65, rot: 135 },
      { dx: d * 0.7, dy: d * 0.65, rot: 45 },
    ];
    return configs.map((c, i) => ({
      name: setNames[i],
      cx: vcx + c.dx,
      cy: vcy + c.dy,
      rx: 165, ry: 95,
      rotation: c.rot,
      color: SET_COLORS[i],
    }));
  }

  // 5 or 6 sets: symmetric pentagonal/hexagonal arrangement of rotated ellipses
  const count = Math.min(n, 6);
  const step = 360 / count;
  const offset = count === 5 ? 42 : 50;
  const rxVal = count === 5 ? 178 : 155;
  const ryVal = count === 5 ? 82 : 72;

  return setNames.slice(0, count).map((name, i) => {
    const angleDeg = i * step - 90;
    const angleRad = angleDeg * (Math.PI / 180);
    return {
      name,
      cx: vcx + Math.cos(angleRad) * offset,
      cy: vcy + Math.sin(angleRad) * offset,
      rx: rxVal, ry: ryVal,
      rotation: i * step,
      color: SET_COLORS[i % SET_COLORS.length],
    };
  });
}

// Standard layout: overlapping circles for all set counts (simpler, but can't show all intersections for 4+)
function getStandardLayout(setNames: string[], vcx: number, vcy: number): EllipseShape[] {
  const n = setNames.length;

  if (n === 2) {
    const sep = 82;
    return [
      { name: setNames[0], cx: vcx - sep, cy: vcy, rx: 150, ry: 150, rotation: 0, color: SET_COLORS[0] },
      { name: setNames[1], cx: vcx + sep, cy: vcy, rx: 150, ry: 150, rotation: 0, color: SET_COLORS[1] },
    ];
  }

  if (n === 3) {
    const sep = 78;
    return setNames.map((name, i) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 3;
      return {
        name,
        cx: vcx + Math.cos(a) * sep,
        cy: vcy + Math.sin(a) * sep,
        rx: 145, ry: 145, rotation: 0,
        color: SET_COLORS[i],
      };
    });
  }

  // 4+ sets: arrange circles in a ring pattern
  const count = Math.min(n, 6);
  const r = count === 4 ? 130 : count === 5 ? 120 : 110;
  const sep = count === 4 ? 72 : count === 5 ? 78 : 82;

  return setNames.slice(0, count).map((name, i) => {
    const angleDeg = (i * 360) / count - 90;
    const angleRad = angleDeg * (Math.PI / 180);
    return {
      name,
      cx: vcx + Math.cos(angleRad) * sep,
      cy: vcy + Math.sin(angleRad) * sep,
      rx: r, ry: r, rotation: 0,
      color: SET_COLORS[i % SET_COLORS.length],
    };
  });
}

// Select layout based on mode
function getLayout(setNames: string[], vcx: number, vcy: number, mode: LayoutMode): EllipseShape[] {
  if (mode === 'standard') return getStandardLayout(setNames, vcx, vcy);
  return getEdwardsLayout(setNames, vcx, vcy);
}

// Single-pass: classify every sampled point into its region mask, keep the most interior point per region
function findAllRegionCenters(
  ellipses: EllipseShape[],
  svgW: number,
  svgH: number,
): Map<number, { x: number; y: number }> {
  const n = ellipses.length;
  const best = new Map<number, { x: number; y: number; score: number }>();

  const step = 4;
  for (let px = 8; px < svgW - 8; px += step) {
    for (let py = 8; py < svgH - 8; py += step) {
      let mask = 0;
      let minAbsDist = Infinity;

      for (let i = 0; i < n; i++) {
        if (insideEllipse(px, py, ellipses[i])) {
          mask |= (1 << i);
        }
        const absDist = Math.abs(ellipseNormDist(px, py, ellipses[i]));
        if (absDist < minAbsDist) minAbsDist = absDist;
      }

      if (mask === 0) continue; // outside everything

      const cur = best.get(mask);
      if (!cur || minAbsDist > cur.score) {
        best.set(mask, { x: px, y: py, score: minAbsDist });
      }
    }
  }

  return new Map([...best.entries()].map(([k, v]) => [k, { x: v.x, y: v.y }]));
}

// Label at the outermost tip of the ellipse's major axis
function getLabelPos(e: EllipseShape, vcx: number, vcy: number) {
  const rotRad = e.rotation * (Math.PI / 180);
  // Two tips of major axis
  const tip1 = { x: e.cx + e.rx * Math.cos(rotRad), y: e.cy + e.rx * Math.sin(rotRad) };
  const tip2 = { x: e.cx - e.rx * Math.cos(rotRad), y: e.cy - e.rx * Math.sin(rotRad) };
  const d1 = (tip1.x - vcx) ** 2 + (tip1.y - vcy) ** 2;
  const d2 = (tip2.x - vcx) ** 2 + (tip2.y - vcy) ** 2;
  const tip = d1 > d2 ? tip1 : tip2;
  const dx = tip.x - vcx;
  const dy = tip.y - vcy;
  const dist = Math.sqrt(dx * dx + dy * dy) || 1;
  return { x: tip.x + (dx / dist) * 18, y: tip.y + (dy / dist) * 18 };
}

export function VennDiagram({ data, dark }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [selected, setSelected] = useState<VennRegion | null>(null);
  const [colors, setColors] = useState<Record<string, string>>({});
  const [enabledSets, setEnabledSets] = useState<Set<string> | null>(null);
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('edwards');
  const [setOrder, setSetOrder] = useState<string[] | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const dragSrcIdx = useRef<number | null>(null);

  const svgW = 620;
  const svgH = 540;
  const vcx = svgW / 2;
  const vcy = svgH / 2 + 5;

  const allSetNames = useMemo(() => {
    const base = data.setNames.slice(0, 6);
    if (!setOrder) return base;
    // Apply custom ordering: only include names that still exist in data
    const valid = setOrder.filter(n => base.includes(n));
    // Append any new sets not in the order
    const remaining = base.filter(n => !valid.includes(n));
    return [...valid, ...remaining];
  }, [data.setNames, setOrder]);

  // Active sets (respects toggles)
  const activeNames = useMemo(() => {
    if (!enabledSets) return allSetNames;
    return allSetNames.filter(s => enabledSets.has(s));
  }, [allSetNames, enabledSets]);

  // Build filtered data limited to active sets
  const filteredData = useMemo((): ParsedData => {
    const newSets = new Map<string, Set<string>>();
    const newItems = new Map<string, Set<string>>();
    for (const name of activeNames) {
      if (data.sets.has(name)) newSets.set(name, data.sets.get(name)!);
    }
    for (const [elem, memberSets] of data.items) {
      const filtered = new Set([...memberSets].filter(s => activeNames.includes(s)));
      if (filtered.size > 0) newItems.set(elem, filtered);
    }
    return { items: newItems, sets: newSets, setNames: activeNames };
  }, [data, activeNames]);

  const ellipses = useMemo(
    () => getLayout(activeNames, vcx, vcy, layoutMode),
    [activeNames, vcx, vcy, layoutMode],
  );

  // Find geometric region centers (independent of data counts)
  const regionCenters = useMemo(
    () => findAllRegionCenters(ellipses, svgW, svgH),
    [ellipses, svgW, svgH],
  );

  // Build all regions with data counts
  const regions = useMemo((): VennRegion[] => {
    const n = activeNames.length;
    const result: VennRegion[] = [];

    for (let mask = 1; mask < (1 << n); mask++) {
      const pos = regionCenters.get(mask);
      if (!pos) continue; // region doesn't exist geometrically

      const included: string[] = [];
      for (let i = 0; i < n; i++) {
        if (mask & (1 << i)) included.push(activeNames[i]);
      }

      const elements = computeExclusiveIntersection(filteredData, included);

      result.push({
        mask,
        label: included.length === n
          ? 'All sets'
          : included.length === 1
            ? `${included[0]} only`
            : included.join(' \u2229 '),
        sets: included,
        count: elements.length,
        x: pos.x,
        y: pos.y,
      });
    }

    return result;
  }, [activeNames, filteredData, regionCenters]);

  const getColor = (name: string, fallback: string) => colors[name] || fallback;

  const selectedElements = useMemo(() => {
    if (!selected) return [];
    return computeExclusiveIntersection(filteredData, selected.sets);
  }, [selected, filteredData]);

  // Initialize enabledSets on first render
  const toggleSet = (name: string) => {
    setSelected(null);
    setEnabledSets(prev => {
      const current = prev ?? new Set(allSetNames);
      const next = new Set(current);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      if (next.size < 2) return current; // keep at least 2
      return next;
    });
  };

  // Whether the layout toggle matters (only for 4+ active sets)
  const showLayoutToggle = activeNames.length >= 4;

  // --- Drag-and-drop handlers ---
  const handleDragStart = useCallback((e: ReactDragEvent<HTMLButtonElement>, idx: number) => {
    dragSrcIdx.current = idx;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(idx));
    // Style the dragged element
    const target = e.currentTarget;
    requestAnimationFrame(() => {
      target.style.opacity = '0.4';
    });
  }, []);

  const handleDragEnd = useCallback((e: ReactDragEvent<HTMLButtonElement>) => {
    e.currentTarget.style.opacity = '1';
    dragSrcIdx.current = null;
    setDragOverIdx(null);
  }, []);

  const handleDragOver = useCallback((e: ReactDragEvent<HTMLButtonElement>, idx: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverIdx(idx);
  }, []);

  const handleDragLeave = useCallback(() => {
    setDragOverIdx(null);
  }, []);

  const handleDrop = useCallback((e: ReactDragEvent<HTMLButtonElement>, dropIdx: number) => {
    e.preventDefault();
    setDragOverIdx(null);
    const srcIdx = dragSrcIdx.current;
    if (srcIdx === null || srcIdx === dropIdx) return;

    setSelected(null);
    const currentOrder = [...allSetNames];
    const [moved] = currentOrder.splice(srcIdx, 1);
    currentOrder.splice(dropIdx, 0, moved);
    setSetOrder(currentOrder);
    dragSrcIdx.current = null;
  }, [allSetNames]);

  if (allSetNames.length < 2) {
    return (
      <div className={`text-center py-12 ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}>
        <p className="font-display text-xl mb-2">Need at least 2 sets</p>
        <p className="text-sm">Load data with 2-6 distinct groups to generate a Venn diagram.</p>
      </div>
    );
  }

  return (
    <div className="animate-fade-in-up">
      {/* Top controls row: color pickers + layout toggle */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        {allSetNames.map((name, i) => {
          const color = getColor(name, SET_COLORS[i]);
          const isOn = !enabledSets || enabledSets.has(name);
          return (
            <label key={name} className="flex items-center gap-2 text-sm">
              <input
                type="color"
                value={color}
                onChange={(e) => setColors(prev => ({ ...prev, [name]: e.target.value }))}
                className="w-5 h-5 rounded cursor-pointer border-0"
              />
              <span className={`font-mono text-xs ${!isOn ? 'line-through opacity-40' : ''}`}>{name}</span>
            </label>
          );
        })}

        {/* Edwards / Standard layout toggle */}
        {showLayoutToggle && (
          <div className={`ml-auto flex items-center gap-1 rounded-md border px-1 py-0.5
            ${dark ? 'border-dark-rule' : 'border-rule'}`}>
            <button
              onClick={() => { setLayoutMode('standard'); setSelected(null); }}
              className={`px-2 py-1 rounded font-mono text-xs transition-all cursor-pointer
                ${layoutMode === 'standard'
                  ? (dark ? 'bg-dark-surface text-dark-ink' : 'bg-parchment text-ink')
                  : (dark ? 'text-dark-muted hover:text-dark-ink' : 'text-ink-muted hover:text-ink')
                }`}
            >
              Standard
            </button>
            <button
              onClick={() => { setLayoutMode('edwards'); setSelected(null); }}
              className={`px-2 py-1 rounded font-mono text-xs transition-all cursor-pointer
                ${layoutMode === 'edwards'
                  ? (dark ? 'bg-dark-surface text-dark-ink' : 'bg-parchment text-ink')
                  : (dark ? 'text-dark-muted hover:text-dark-ink' : 'text-ink-muted hover:text-ink')
                }`}
            >
              Edwards
            </button>
          </div>
        )}
      </div>

      <div className="flex gap-5">
        {/* SVG diagram */}
        <div className="flex-1 relative">
          <svg ref={svgRef} viewBox={`0 0 ${svgW} ${svgH}`} className="w-full max-w-[640px]">
            <defs>
              {ellipses.map((e) => (
                <radialGradient key={e.name} id={`vg-${e.name}`}>
                  <stop offset="0%" stopColor={getColor(e.name, e.color)} stopOpacity="0.08" />
                  <stop offset="100%" stopColor={getColor(e.name, e.color)} stopOpacity="0.3" />
                </radialGradient>
              ))}
            </defs>

            {/* Ellipses */}
            {ellipses.map((e) => {
              const lbl = getLabelPos(e, vcx, vcy);
              return (
                <g key={e.name}>
                  <ellipse
                    cx={e.cx} cy={e.cy} rx={e.rx} ry={e.ry}
                    transform={`rotate(${e.rotation}, ${e.cx}, ${e.cy})`}
                    fill={`url(#vg-${e.name})`}
                    stroke={getColor(e.name, e.color)}
                    strokeWidth={1.8}
                    opacity={0.88}
                  />
                  <text
                    x={lbl.x} y={lbl.y}
                    textAnchor="middle" dominantBaseline="middle"
                    fontFamily="DM Serif Display" fontSize={15}
                    fill={getColor(e.name, e.color)} fontWeight={600}
                  >
                    {e.name}
                  </text>
                </g>
              );
            })}

            {/* Region counts */}
            {regions.map((region) => {
              const isSelected = selected?.mask === region.mask;
              const isZero = region.count === 0;
              return (
                <g
                  key={region.mask}
                  onClick={() => setSelected(isSelected ? null : region)}
                  className="cursor-pointer"
                >
                  <text
                    x={region.x} y={region.y + 1}
                    textAnchor="middle" dominantBaseline="middle"
                    fontSize={isZero ? 11 : 14}
                    fontFamily="IBM Plex Mono"
                    fontWeight={isZero ? 400 : 700}
                    fill={
                      isSelected ? '#c44536'
                      : isZero ? (dark ? '#555' : '#aaa')
                      : (dark ? '#e8e2d8' : '#1a1614')
                    }
                    stroke={dark ? 'rgba(20,18,16,0.5)' : 'rgba(255,255,255,0.7)'}
                    strokeWidth={3}
                    paintOrder="stroke"
                  >
                    {region.count}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Toggle buttons -- bottom-right */}
          <div className={`absolute bottom-2 right-2 flex flex-col gap-1 p-2 rounded-lg border text-xs
            ${dark ? 'bg-dark-card/90 border-dark-rule' : 'bg-white/90 border-rule'}`}>
            {allSetNames.map((name, i) => {
              const isOn = !enabledSets || enabledSets.has(name);
              const color = getColor(name, SET_COLORS[i]);
              return (
                <button
                  key={name}
                  onClick={() => toggleSet(name)}
                  className={`flex items-center gap-2 px-2 py-1 rounded transition-all cursor-pointer
                    ${isOn ? '' : 'opacity-40'}`}
                >
                  <span className="font-mono text-[10px]">{isOn ? 'on' : 'off'}</span>
                  <span className="w-4 h-3 rounded-sm" style={{ background: color, opacity: isOn ? 0.6 : 0.2 }} />
                </button>
              );
            })}
          </div>

          <ExportButtons svgRef={svgRef} filename="venn-diagram" dark={dark} />
        </div>

        {/* Element list panel */}
        {selected && selected.count > 0 && (
          <div className={`w-56 shrink-0 rounded-lg border p-4 animate-slide-in max-h-[480px] overflow-y-auto
            ${dark ? 'bg-dark-card border-dark-rule' : 'bg-white border-rule'}`}>
            <h4 className="font-display text-sm mb-1">{selected.label}</h4>
            <p className={`text-xs font-mono mb-3 ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}>
              {selected.count} elements
            </p>
            <div className="space-y-1">
              {selectedElements.map((el) => (
                <div
                  key={el}
                  className={`text-xs font-mono px-2 py-1 rounded ${dark ? 'bg-dark-surface' : 'bg-parchment'}`}
                >
                  {el}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Draggable set reordering chips */}
      <div className={`mt-3 flex items-center gap-2 flex-wrap`}>
        <span className={`font-mono text-[10px] uppercase tracking-wider select-none
          ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}>
          Set order
        </span>
        {allSetNames.map((name, i) => {
          const color = getColor(name, SET_COLORS[i]);
          const isDragOver = dragOverIdx === i;
          return (
            <button
              key={name}
              draggable
              onDragStart={(e) => handleDragStart(e, i)}
              onDragEnd={handleDragEnd}
              onDragOver={(e) => handleDragOver(e, i)}
              onDragLeave={handleDragLeave}
              onDrop={(e) => handleDrop(e, i)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-mono text-xs
                cursor-grab active:cursor-grabbing transition-all select-none
                ${dark
                  ? 'bg-dark-card border-dark-rule hover:border-dark-ink/40'
                  : 'bg-white border-rule hover:border-ink/30'
                }
                ${isDragOver
                  ? (dark ? 'ring-2 ring-accent/50 border-accent/60' : 'ring-2 ring-accent/40 border-accent/50')
                  : ''
                }`}
              style={{ borderLeftColor: color, borderLeftWidth: '3px' }}
            >
              <span className="w-2 h-2 rounded-full shrink-0" style={{ background: color }} />
              {name}
              <span className={`text-[9px] ml-0.5 ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}>
                &#x2630;
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
