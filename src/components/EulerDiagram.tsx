import { useMemo, useRef } from 'react';
import type { ParsedData } from '../utils/setOperations';
import { SET_COLORS } from '../utils/setOperations';
import { ExportButtons } from './ExportButtons.tsx';

interface Props {
  data: ParsedData;
  dark: boolean;
}

export function EulerDiagram({ data, dark }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const { setNames, sets } = data;

  const layout = useMemo(() => {
    if (setNames.length < 2) return null;

    const maxSize = Math.max(...setNames.map(n => sets.get(n)!.size));
    const minR = 40;
    const maxR = 140;

    const circles = setNames.map((name, i) => {
      const size = sets.get(name)!.size;
      const r = minR + (maxR - minR) * Math.sqrt(size / maxSize);
      const angle = -Math.PI / 2 + (i * 2 * Math.PI) / setNames.length;
      const spread = Math.max(60, maxR * 0.6);
      return {
        name,
        size,
        r,
        cx: 300 + Math.cos(angle) * spread,
        cy: 250 + Math.sin(angle) * spread,
        color: SET_COLORS[i % SET_COLORS.length],
      };
    });

    // Compute pairwise overlaps and adjust positions
    for (let iter = 0; iter < 50; iter++) {
      for (let i = 0; i < circles.length; i++) {
        for (let j = i + 1; j < circles.length; j++) {
          const a = circles[i];
          const b = circles[j];
          const setA = sets.get(a.name)!;
          const setB = sets.get(b.name)!;
          const overlap = [...setA].filter(x => setB.has(x)).length;
          const overlapRatio = overlap / Math.min(setA.size, setB.size);

          const dx = b.cx - a.cx;
          const dy = b.cy - a.cy;
          const dist = Math.sqrt(dx * dx + dy * dy);
          const targetDist = (a.r + b.r) * (1 - overlapRatio * 0.6);

          if (dist > 0) {
            const force = (dist - targetDist) * 0.05;
            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;
            a.cx += fx;
            a.cy += fy;
            b.cx -= fx;
            b.cy -= fy;
          }
        }
      }
    }

    // Re-center
    const avgX = circles.reduce((s, c) => s + c.cx, 0) / circles.length;
    const avgY = circles.reduce((s, c) => s + c.cy, 0) / circles.length;
    circles.forEach(c => {
      c.cx += 300 - avgX;
      c.cy += 250 - avgY;
    });

    return circles;
  }, [setNames, sets]);

  if (!layout || setNames.length < 2) {
    return (
      <div className={`text-center py-12 ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}>
        <p className="font-display text-xl mb-2">Need at least 2 sets</p>
        <p className="text-sm">Load data with 2+ groups for an Euler diagram.</p>
      </div>
    );
  }

  const totalElements = data.items.size;

  return (
    <div className="animate-fade-in-up">
      <svg ref={svgRef} viewBox="0 0 600 500" className="w-full max-w-[650px] mx-auto">
        <defs>
          {layout.map(c => (
            <radialGradient key={c.name} id={`euler-grad-${c.name}`}>
              <stop offset="0%" stopColor={c.color} stopOpacity="0.08" />
              <stop offset="70%" stopColor={c.color} stopOpacity="0.2" />
              <stop offset="100%" stopColor={c.color} stopOpacity="0.3" />
            </radialGradient>
          ))}
        </defs>

        {layout.map(c => (
          <g key={c.name}>
            <circle
              cx={c.cx} cy={c.cy} r={c.r}
              fill={`url(#euler-grad-${c.name})`}
              stroke={c.color}
              strokeWidth={2}
              strokeOpacity={0.7}
            />
            {/* Label with count */}
            <text
              x={c.cx}
              y={c.cy - c.r - 12}
              textAnchor="middle"
              fontSize={13}
              fontWeight={600}
              fill={dark ? '#e8e2d8' : '#1a1614'}
              fontFamily="DM Serif Display"
            >
              {c.name}
            </text>
            <text
              x={c.cx}
              y={c.cy}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize={16}
              fontWeight={600}
              fontFamily="IBM Plex Mono"
              fill={dark ? '#e8e2d8' : '#1a1614'}
            >
              {c.size}
            </text>
            <text
              x={c.cx}
              y={c.cy + 18}
              textAnchor="middle"
              fontSize={10}
              fontFamily="IBM Plex Mono"
              fill={dark ? '#8a7e76' : '#8a7e76'}
            >
              {((c.size / totalElements) * 100).toFixed(1)}%
            </text>
          </g>
        ))}
      </svg>

      {/* Legend */}
      <div className="flex flex-wrap justify-center gap-4 mt-4">
        {layout.map(c => (
          <div key={c.name} className="flex items-center gap-2 text-sm">
            <div className="w-3 h-3 rounded-full" style={{ background: c.color }} />
            <span className="font-mono text-xs">{c.name}: {c.size} items</span>
          </div>
        ))}
      </div>

      <ExportButtons svgRef={svgRef} filename="euler-diagram" dark={dark} />
    </div>
  );
}
