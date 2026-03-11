import { useEffect, useRef, useMemo, useCallback, useState } from 'react';
import type { ParsedData } from '../utils/setOperations';
import { SET_COLORS } from '../utils/setOperations';
import { ExportButtons } from './ExportButtons.tsx';

interface Props {
  data: ParsedData;
  dark: boolean;
}

interface NetNode {
  id: string;
  x: number;
  y: number;
  type: 'set' | 'element';
  memberSets: string[];
  color: string;
  r: number;
}

interface NetEdge {
  elementId: string;
  setName: string;
  color: string;
}

type ColorMode = 'membership' | 'single' | 'shared';

// Attempt a stable-ish hash for consistent layout across renders
function hashStr(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  }
  return h;
}

/** Interpolate between two hex colors by factor t (0..1) */
function lerpColor(a: string, b: string, t: number): string {
  const parse = (hex: string) => {
    const v = parseInt(hex.replace('#', ''), 16);
    return [(v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff] as const;
  };
  const [ar, ag, ab] = parse(a);
  const [br, bg, bb] = parse(b);
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return `rgb(${r},${g},${bl})`;
}

export function VennNetwork({ data, dark }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nodesRef = useRef<NetNode[]>([]);
  const edgesRef = useRef<NetEdge[]>([]);
  const panRef = useRef({ x: 0, y: 0, scale: 1 });
  const dragRef = useRef<{ node: NetNode | null; ox: number; oy: number }>({
    node: null, ox: 0, oy: 0,
  });
  const rafRef = useRef(0);

  // --- Feature 1: Batch editing state ---
  const [nodeScale, setNodeScale] = useState(1);
  const [edgeOpacity, setEdgeOpacity] = useState(0.35);
  const [edgeWidth, setEdgeWidth] = useState(0.7);
  const [labelSize, setLabelSize] = useState(13);
  const [showLabels, setShowLabels] = useState(true);
  const [showEdges, setShowEdges] = useState(true);

  // --- Feature 2: Layout optimization state ---
  const [optimizing, setOptimizing] = useState(false);

  // --- Feature 3: Color mode state ---
  const [colorMode, setColorMode] = useState<ColorMode>('single');

  // Store batch settings in a ref so draw() always reads latest without re-creating
  const settingsRef = useRef({
    nodeScale, edgeOpacity, edgeWidth, labelSize, showLabels, showEdges, colorMode,
  });
  settingsRef.current = {
    nodeScale, edgeOpacity, edgeWidth, labelSize, showLabels, showEdges, colorMode,
  };

  const { setNames, items, sets } = data;
  const n = setNames.length;

  const CW = 850;
  const CH = 700;
  const cx = CW / 2;
  const cy = CH / 2;

  // Build deterministic layout
  useMemo(() => {
    const nodes: NetNode[] = [];
    const edges: NetEdge[] = [];
    const setNodeMap = new Map<string, NetNode>();

    const setRadius = Math.min(220, 150 + n * 15);
    const uniqueFanDist = 120;
    const uniqueSpread = Math.min(1.4, 0.6 + (1.2 / n));

    // --- Set nodes on a circle ---
    setNames.forEach((name, i) => {
      const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      const node: NetNode = {
        id: `set:${name}`,
        x: cx + Math.cos(angle) * setRadius,
        y: cy + Math.sin(angle) * setRadius,
        type: 'set',
        memberSets: [name],
        color: SET_COLORS[i % SET_COLORS.length],
        r: 6,
      };
      nodes.push(node);
      setNodeMap.set(name, node);
    });

    // Classify elements
    const uniqueBySet = new Map<string, string[]>();
    const sharedElements: [string, string[]][] = [];
    setNames.forEach(s => uniqueBySet.set(s, []));

    // Limit elements for performance
    const allEntries = [...items.entries()];
    const maxElements = 400;
    const limited = allEntries.length > maxElements
      ? allEntries.sort((a, b) => hashStr(a[0]) - hashStr(b[0])).slice(0, maxElements)
      : allEntries;

    for (const [element, memberSetsFull] of limited) {
      const memberArr = [...memberSetsFull].filter(s => setNames.includes(s));
      if (memberArr.length === 0) continue;

      if (memberArr.length === 1) {
        uniqueBySet.get(memberArr[0])!.push(element);
      } else {
        sharedElements.push([element, memberArr]);
      }
    }

    // --- Unique elements: fan outward from their set node ---
    for (const [setName, uniqueEls] of uniqueBySet) {
      const setIdx = setNames.indexOf(setName);
      const baseAngle = -Math.PI / 2 + (setIdx * 2 * Math.PI) / n;
      const count = uniqueEls.length;

      uniqueEls.forEach((el, j) => {
        const t = count > 1 ? (j / (count - 1) - 0.5) : 0;
        const elAngle = baseAngle + t * uniqueSpread;
        const dist = setRadius + 30 + (uniqueFanDist * (0.5 + 0.5 * ((hashStr(el) & 0xFF) / 255)));

        nodes.push({
          id: `el:${el}`,
          x: cx + Math.cos(elAngle) * dist,
          y: cy + Math.sin(elAngle) * dist,
          type: 'element',
          memberSets: [setName],
          color: SET_COLORS[setIdx % SET_COLORS.length],
          r: 2,
        });

        edges.push({
          elementId: `el:${el}`,
          setName,
          color: SET_COLORS[setIdx % SET_COLORS.length],
        });
      });
    }

    // --- Shared elements: position between their parent sets ---
    for (const [element, memberArr] of sharedElements) {
      // Average angle of parent sets
      let sumX = 0, sumY = 0;
      for (const s of memberArr) {
        const sNode = setNodeMap.get(s)!;
        sumX += sNode.x;
        sumY += sNode.y;
      }
      const avgX = sumX / memberArr.length;
      const avgY = sumY / memberArr.length;

      // Position between center and average of parents, with hash-based jitter
      const h = hashStr(element);
      const jitterAngle = ((h & 0xFFF) / 0xFFF) * Math.PI * 2;
      const jitterDist = 15 + ((h >>> 12) & 0xFF) / 255 * 50;
      const pull = memberArr.length === n ? 0.1 : 0.55; // all-shared → very center

      const ex = cx + (avgX - cx) * pull + Math.cos(jitterAngle) * jitterDist;
      const ey = cy + (avgY - cy) * pull + Math.sin(jitterAngle) * jitterDist;

      const elColor = memberArr.length === n
        ? '#7c6f85'
        : SET_COLORS[setNames.indexOf(memberArr[0]) % SET_COLORS.length];

      nodes.push({
        id: `el:${element}`,
        x: ex,
        y: ey,
        type: 'element',
        memberSets: memberArr,
        color: elColor,
        r: 2.5,
      });

      for (const s of memberArr) {
        edges.push({
          elementId: `el:${element}`,
          setName: s,
          color: SET_COLORS[setNames.indexOf(s) % SET_COLORS.length],
        });
      }
    }

    nodesRef.current = nodes;
    edgesRef.current = edges;
  }, [data, setNames, n, cx, cy, items, sets]);

  // --- Feature 3: Compute node color based on color mode ---
  const getNodeColor = useCallback((node: NetNode, mode: ColorMode): string => {
    if (node.type === 'set') return node.color;

    switch (mode) {
      case 'single':
        // Current behavior: color of first parent set
        return node.color;

      case 'membership': {
        // Color by how many sets the element belongs to
        const count = node.memberSets.length;
        const maxCount = Math.max(n, 2);
        const t = Math.min(1, (count - 1) / (maxCount - 1));
        const lightColor = dark ? '#6b7280' : '#d4c5a9';
        const darkColor = dark ? '#f59e0b' : '#7c2d12';
        return lerpColor(lightColor, darkColor, t);
      }

      case 'shared': {
        // Shared elements get bright highlight, unique are muted
        if (node.memberSets.length > 1) {
          return dark ? '#f59e0b' : '#dc2626';
        }
        return dark ? '#4b5563' : '#c4b5a0';
      }

      default:
        return node.color;
    }
  }, [n, dark]);

  // --- Drawing ---
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const settings = settingsRef.current;
    const { x: px, y: py, scale } = panRef.current;
    ctx.clearRect(0, 0, CW, CH);
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(scale, scale);

    const nodes = nodesRef.current;
    const edges = edgesRef.current;
    const nodeMap = new Map(nodes.map(nd => [nd.id, nd]));

    // Draw edges as quadratic bezier curves
    if (settings.showEdges) {
      ctx.lineWidth = settings.edgeWidth;
      for (const edge of edges) {
        const elNode = nodeMap.get(edge.elementId);
        const setNode = nodeMap.get(`set:${edge.setName}`);
        if (!elNode || !setNode) continue;

        // Control point: perpendicular offset from midpoint
        const mx = (elNode.x + setNode.x) / 2;
        const my = (elNode.y + setNode.y) / 2;
        const dx = setNode.x - elNode.x;
        const dy = setNode.y - elNode.y;
        const len = Math.sqrt(dx * dx + dy * dy) || 1;

        // Perpendicular direction
        const perpX = -dy / len;
        const perpY = dx / len;

        // Curvature: hash-based for variety, proportional to distance
        const h = hashStr(edge.elementId + edge.setName);
        const sign = (h & 1) ? 1 : -1;
        const curveMag = len * 0.15 + ((h >>> 1) & 0xFF) / 255 * len * 0.2;

        const ctrlX = mx + perpX * curveMag * sign;
        const ctrlY = my + perpY * curveMag * sign;

        ctx.strokeStyle = edge.color;
        ctx.globalAlpha = settings.edgeOpacity;
        ctx.beginPath();
        ctx.moveTo(elNode.x, elNode.y);
        ctx.quadraticCurveTo(ctrlX, ctrlY, setNode.x, setNode.y);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // Draw element nodes (tiny dots)
    for (const node of nodes) {
      if (node.type !== 'element') continue;
      const fillColor = getNodeColor(node, settings.colorMode);
      ctx.fillStyle = fillColor;
      ctx.globalAlpha = 0.6;
      const scaledR = node.r * settings.nodeScale;
      ctx.beginPath();
      // Diamond shape for shared, circle for unique
      if (node.memberSets.length > 1) {
        const s = scaledR * 1.5;
        ctx.moveTo(node.x, node.y - s);
        ctx.lineTo(node.x + s, node.y);
        ctx.lineTo(node.x, node.y + s);
        ctx.lineTo(node.x - s, node.y);
        ctx.closePath();
      } else {
        ctx.arc(node.x, node.y, scaledR, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    // Draw set nodes (small colored circles with glow)
    for (const node of nodes) {
      if (node.type !== 'set') continue;
      ctx.globalAlpha = 1;
      const scaledR = node.r * settings.nodeScale;

      // Glow
      ctx.shadowColor = node.color;
      ctx.shadowBlur = 12;
      ctx.fillStyle = node.color;
      ctx.beginPath();
      ctx.arc(node.x, node.y, scaledR, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // White center dot
      ctx.fillStyle = dark ? '#1e1c19' : '#ffffff';
      ctx.beginPath();
      ctx.arc(node.x, node.y, scaledR * 0.45, 0, Math.PI * 2);
      ctx.fill();

      // Label
      if (settings.showLabels) {
        ctx.fillStyle = node.color;
        ctx.font = `600 ${settings.labelSize}px "DM Serif Display", serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        // Position label outward from center
        const dx = node.x - cx;
        const dy = node.y - cy;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        ctx.fillText(
          node.memberSets[0],
          node.x + (dx / dist) * 20,
          node.y + (dy / dist) * 20,
        );
      }
    }

    ctx.restore();
  }, [dark, cx, cy, CW, CH, getNodeColor]);

  // Animation loop (just for smooth drag/zoom redraw)
  useEffect(() => {
    let running = true;
    const tick = () => {
      if (!running) return;
      draw();
      rafRef.current = requestAnimationFrame(tick);
    };
    // Draw once immediately, then only on interaction
    draw();
    // Use a slower loop just for drag smoothness
    const interval = setInterval(draw, 50);
    return () => {
      running = false;
      cancelAnimationFrame(rafRef.current);
      clearInterval(interval);
    };
  }, [draw]);

  // Mouse interactions (drag + zoom)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const getNodeAt = (mx: number, my: number): NetNode | null => {
      const { x: px, y: py, scale } = panRef.current;
      const wx = (mx - px) / scale;
      const wy = (my - py) / scale;
      // Only set nodes are draggable
      for (const nd of nodesRef.current) {
        if (nd.type !== 'set') continue;
        const dx = wx - nd.x;
        const dy = wy - nd.y;
        if (dx * dx + dy * dy < 400) return nd;
      }
      return null;
    };

    let isPanning = false;
    let panStartX = 0, panStartY = 0;

    const onDown = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const mx = (e.clientX - rect.left) * (CW / rect.width);
      const my = (e.clientY - rect.top) * (CH / rect.height);
      const node = getNodeAt(mx, my);
      if (node) {
        const { x: px, y: py, scale } = panRef.current;
        dragRef.current = {
          node,
          ox: (mx - px) / scale - node.x,
          oy: (my - py) / scale - node.y,
        };
      } else {
        isPanning = true;
        panStartX = e.clientX - panRef.current.x;
        panStartY = e.clientY - panRef.current.y;
      }
    };

    const onMove = (e: MouseEvent) => {
      const { node, ox, oy } = dragRef.current;
      if (node) {
        const rect = canvas.getBoundingClientRect();
        const mx = (e.clientX - rect.left) * (CW / rect.width);
        const my = (e.clientY - rect.top) * (CH / rect.height);
        const { x: px, y: py, scale } = panRef.current;
        node.x = (mx - px) / scale - ox;
        node.y = (my - py) / scale - oy;
      } else if (isPanning) {
        panRef.current.x = e.clientX - panStartX;
        panRef.current.y = e.clientY - panStartY;
      }
    };

    const onUp = () => {
      dragRef.current.node = null;
      isPanning = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mx = (e.clientX - rect.left) * (CW / rect.width);
      const my = (e.clientY - rect.top) * (CH / rect.height);
      const delta = e.deltaY > 0 ? 0.92 : 1.08;
      const prev = panRef.current.scale;
      const next = Math.max(0.2, Math.min(4, prev * delta));
      // Zoom toward cursor
      panRef.current.x = mx - (mx - panRef.current.x) * (next / prev);
      panRef.current.y = my - (my - panRef.current.y) * (next / prev);
      panRef.current.scale = next;
    };

    canvas.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      canvas.removeEventListener('mousedown', onDown);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [CW, CH]);

  // --- Feature 2: Force-directed layout optimization ---
  const runOptimizeLayout = useCallback(() => {
    if (optimizing) return;
    setOptimizing(true);

    const nodes = nodesRef.current;
    const edges = edgesRef.current;
    const nodeMap = new Map(nodes.map(nd => [nd.id, nd]));

    // Save original set positions so they stay roughly in place
    const setOriginals = new Map<string, { x: number; y: number }>();
    for (const nd of nodes) {
      if (nd.type === 'set') {
        setOriginals.set(nd.id, { x: nd.x, y: nd.y });
      }
    }

    const totalIterations = 100;
    const chunkSize = 10;
    let iter = 0;

    function runChunk() {
      const end = Math.min(iter + chunkSize, totalIterations);
      for (; iter < end; iter++) {
        const decay = 1 - iter / totalIterations; // Cooling factor
        const repStrength = 800 * decay;
        const attractStrength = 0.005 * decay;
        const setAnchorStrength = 0.15;

        // Compute forces
        const forces = new Map<string, { fx: number; fy: number }>();
        for (const nd of nodes) {
          forces.set(nd.id, { fx: 0, fy: 0 });
        }

        // Repulsion between element nodes (sample pairs if too many)
        const elementNodes = nodes.filter(nd => nd.type === 'element');
        const sampleLimit = 200;
        const sampled = elementNodes.length > sampleLimit
          ? elementNodes.filter((_, i) => i % Math.ceil(elementNodes.length / sampleLimit) === 0)
          : elementNodes;

        for (let i = 0; i < sampled.length; i++) {
          for (let j = i + 1; j < sampled.length; j++) {
            const a = sampled[i];
            const b = sampled[j];
            const dx = a.x - b.x;
            const dy = a.y - b.y;
            const distSq = dx * dx + dy * dy + 1;
            const force = repStrength / distSq;
            const dist = Math.sqrt(distSq);
            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;
            forces.get(a.id)!.fx += fx;
            forces.get(a.id)!.fy += fy;
            forces.get(b.id)!.fx -= fx;
            forces.get(b.id)!.fy -= fy;
          }
        }

        // Attraction along edges
        for (const edge of edges) {
          const elNode = nodeMap.get(edge.elementId);
          const setNode = nodeMap.get(`set:${edge.setName}`);
          if (!elNode || !setNode) continue;

          const dx = setNode.x - elNode.x;
          const dy = setNode.y - elNode.y;
          const fx = dx * attractStrength;
          const fy = dy * attractStrength;
          const f = forces.get(elNode.id);
          if (f) {
            f.fx += fx;
            f.fy += fy;
          }
        }

        // Apply forces
        for (const nd of nodes) {
          const f = forces.get(nd.id)!;
          if (nd.type === 'set') {
            // Set nodes: anchor back toward original position
            const orig = setOriginals.get(nd.id)!;
            nd.x += (orig.x - nd.x) * setAnchorStrength;
            nd.y += (orig.y - nd.y) * setAnchorStrength;
          } else {
            // Clamp force magnitude
            const mag = Math.sqrt(f.fx * f.fx + f.fy * f.fy);
            const maxForce = 8 * decay + 0.5;
            if (mag > maxForce) {
              f.fx = (f.fx / mag) * maxForce;
              f.fy = (f.fy / mag) * maxForce;
            }
            nd.x += f.fx;
            nd.y += f.fy;
          }
        }
      }

      if (iter < totalIterations) {
        setTimeout(runChunk, 0);
      } else {
        setOptimizing(false);
      }
    }

    setTimeout(runChunk, 0);
  }, [optimizing]);

  if (setNames.length < 2) {
    return (
      <div className={`text-center py-12 ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}>
        <p className="font-display text-xl mb-2">Need at least 2 sets</p>
        <p className="text-sm">Load data to generate a Venn network.</p>
      </div>
    );
  }

  const totalElements = items.size;
  const displayed = Math.min(totalElements, 400);

  // Shared style classes for the controls panel
  const panelBg = dark
    ? 'bg-dark-surface border-dark-rule text-dark-text'
    : 'bg-parchment border-rule text-ink';
  const mutedText = dark ? 'text-dark-muted' : 'text-ink-muted';
  const btnBase = `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-xs font-medium transition-all cursor-pointer`;
  const btnVariant = dark
    ? 'bg-dark-surface border border-dark-rule text-dark-text hover:bg-dark-rule'
    : 'bg-parchment border border-rule text-ink hover:bg-rule';

  return (
    <div className="animate-fade-in-up">
      <p className={`text-xs font-mono mb-3 ${mutedText}`}>
        Drag set nodes to rearrange. Scroll to zoom. Pan by dragging background.
        Showing {displayed} of {totalElements} elements.
      </p>

      {/* --- Controls Panel --- */}
      <div className={`border rounded-lg p-3 mb-3 font-mono text-xs ${panelBg}`}>
        <div className="flex flex-wrap gap-x-6 gap-y-3 items-end">

          {/* Node size */}
          <label className="flex flex-col gap-1">
            <span className={mutedText}>Node size ({nodeScale.toFixed(1)}x)</span>
            <input
              type="range"
              min="0.5"
              max="3"
              step="0.1"
              value={nodeScale}
              onChange={e => setNodeScale(parseFloat(e.target.value))}
              className="w-24 accent-current"
            />
          </label>

          {/* Edge opacity */}
          <label className="flex flex-col gap-1">
            <span className={mutedText}>Edge opacity ({edgeOpacity.toFixed(2)})</span>
            <input
              type="range"
              min="0.1"
              max="1"
              step="0.05"
              value={edgeOpacity}
              onChange={e => setEdgeOpacity(parseFloat(e.target.value))}
              className="w-24 accent-current"
            />
          </label>

          {/* Edge width */}
          <label className="flex flex-col gap-1">
            <span className={mutedText}>Edge width ({edgeWidth.toFixed(1)})</span>
            <input
              type="range"
              min="0.3"
              max="3"
              step="0.1"
              value={edgeWidth}
              onChange={e => setEdgeWidth(parseFloat(e.target.value))}
              className="w-24 accent-current"
            />
          </label>

          {/* Label size */}
          <label className="flex flex-col gap-1">
            <span className={mutedText}>Label size ({labelSize}px)</span>
            <input
              type="range"
              min="8"
              max="20"
              step="1"
              value={labelSize}
              onChange={e => setLabelSize(parseInt(e.target.value))}
              className="w-24 accent-current"
            />
          </label>

          {/* Show/hide labels */}
          <label className={`flex items-center gap-1.5 cursor-pointer select-none ${mutedText}`}>
            <input
              type="checkbox"
              checked={showLabels}
              onChange={e => setShowLabels(e.target.checked)}
              className="accent-current"
            />
            Labels
          </label>

          {/* Show/hide edges */}
          <label className={`flex items-center gap-1.5 cursor-pointer select-none ${mutedText}`}>
            <input
              type="checkbox"
              checked={showEdges}
              onChange={e => setShowEdges(e.target.checked)}
              className="accent-current"
            />
            Edges
          </label>

          {/* Color mode dropdown */}
          <label className="flex flex-col gap-1">
            <span className={mutedText}>Color by</span>
            <select
              value={colorMode}
              onChange={e => setColorMode(e.target.value as ColorMode)}
              className={`rounded px-2 py-1 text-xs font-mono border ${
                dark
                  ? 'bg-dark-surface border-dark-rule text-dark-text'
                  : 'bg-white border-rule text-ink'
              }`}
            >
              <option value="single">Single set</option>
              <option value="membership">Membership count</option>
              <option value="shared">Shared highlight</option>
            </select>
          </label>

          {/* Optimize layout button */}
          <button
            onClick={runOptimizeLayout}
            disabled={optimizing}
            className={`${btnBase} ${btnVariant} ${optimizing ? 'opacity-60 cursor-wait' : ''}`}
          >
            {optimizing ? 'Optimizing...' : 'Optimize Layout'}
          </button>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={CW}
        height={CH}
        className={`w-full rounded-lg border cursor-grab active:cursor-grabbing
          ${dark ? 'bg-dark-surface border-dark-rule' : 'bg-white border-rule'}`}
        style={{ maxHeight: 600 }}
      />
      <div className="flex flex-wrap gap-4 mt-3 justify-center">
        {setNames.map((name, i) => (
          <div key={name} className="flex items-center gap-1.5 text-xs font-mono">
            <div className="w-3 h-3 rounded-full" style={{ background: SET_COLORS[i % SET_COLORS.length] }} />
            <span className={mutedText}>
              {name} ({sets.get(name)!.size})
            </span>
          </div>
        ))}
        <div className="flex items-center gap-1.5 text-xs font-mono">
          <div className="w-3 h-3 rotate-45" style={{ background: '#7c6f85', width: 8, height: 8 }} />
          <span className={mutedText}>Shared</span>
        </div>
      </div>

      <ExportButtons canvasRef={canvasRef} filename="venn-network" dark={dark} />
    </div>
  );
}
