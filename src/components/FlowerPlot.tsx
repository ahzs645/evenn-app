import { useMemo, useRef } from 'react';
import type { ParsedData } from '../utils/setOperations';
import { ExportButtons } from './ExportButtons.tsx';

interface Props {
  data: ParsedData;
  dark: boolean;
}

const PETAL_COLORS = [
  '#6B7FE8', '#E8A0B4', '#C4A855', '#C8D45A', '#9B78C9',
  '#5BBF9E', '#E87C6B', '#7BC8E8', '#D4A06B', '#78C97B',
  '#C96BAE', '#8BB857',
];

export function FlowerPlot({ data, dark }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const { setNames, sets, items } = data;

  const { coreCount, petals } = useMemo(() => {
    // Core = elements shared by ALL sets
    const core: string[] = [];
    for (const [element, memberSets] of items) {
      if (setNames.every(s => memberSets.has(s))) {
        core.push(element);
      }
    }

    // Petals = elements unique to each set (only in that one set)
    const petals = setNames.map((name, i) => {
      const unique: string[] = [];
      const setElements = sets.get(name)!;
      for (const el of setElements) {
        const memberSets = items.get(el)!;
        if (memberSets.size === 1 && memberSets.has(name)) {
          unique.push(el);
        }
      }
      return {
        name,
        uniqueCount: unique.length,
        totalCount: setElements.size,
        color: PETAL_COLORS[i % PETAL_COLORS.length],
      };
    });

    return { coreCount: core.length, petals };
  }, [setNames, sets, items]);

  if (setNames.length < 2) {
    return (
      <div className={`text-center py-12 ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}>
        <p className="font-display text-xl mb-2">Need at least 2 sets</p>
        <p className="text-sm">Load data to generate a flower plot.</p>
      </div>
    );
  }

  const viewSize = 620;
  const cx = viewSize / 2;
  const cy = viewSize / 2;
  const n = petals.length;

  // Sizing
  const coreR = 68;
  const petalRx = 115; // semi-major (length along radial)
  const petalRy = 36;  // semi-minor (width)
  const petalCenterDist = coreR + petalRx * 0.48; // center of each petal ellipse

  return (
    <div className="animate-fade-in-up">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${viewSize} ${viewSize}`}
        className="w-full max-w-[560px] mx-auto"
      >
        {/* Petals: each is a rotated ellipse */}
        {petals.map((petal, i) => {
          const angle = (i * 2 * Math.PI) / n - Math.PI / 2;
          const angleDeg = (i * 360) / n - 90;

          // Ellipse center along the radial direction
          const ecx = cx + Math.cos(angle) * petalCenterDist;
          const ecy = cy + Math.sin(angle) * petalCenterDist;

          // Count position: 55% along the petal from center outward
          const countDist = coreR + petalRx * 0.72;
          const countX = cx + Math.cos(angle) * countDist;
          const countY = cy + Math.sin(angle) * countDist;

          // Label position: just past the tip
          const labelDist = petalCenterDist + petalRx + 16;
          const labelX = cx + Math.cos(angle) * labelDist;
          const labelY = cy + Math.sin(angle) * labelDist;

          return (
            <g key={petal.name}>
              {/* Petal ellipse */}
              <ellipse
                cx={ecx}
                cy={ecy}
                rx={petalRx}
                ry={petalRy}
                transform={`rotate(${angleDeg}, ${ecx}, ${ecy})`}
                fill={petal.color}
                fillOpacity={0.55}
                stroke={petal.color}
                strokeWidth={1}
                strokeOpacity={0.3}
              />

              {/* Unique count on petal */}
              <text
                x={countX}
                y={countY}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={15}
                fontFamily="IBM Plex Mono"
                fontWeight={700}
                fill={dark ? '#e8e2d8' : '#1a1614'}
              >
                {petal.uniqueCount}
              </text>

              {/* Set name beyond tip */}
              <text
                x={labelX}
                y={labelY}
                textAnchor="middle"
                dominantBaseline="middle"
                fontSize={13}
                fontFamily="DM Serif Display"
                fontWeight={600}
                fill={dark ? '#c4bab2' : '#3d3632'}
              >
                {petal.name}
              </text>
            </g>
          );
        })}

        {/* White core circle — drawn on top to cover petal bases */}
        <circle
          cx={cx}
          cy={cy}
          r={coreR}
          fill={dark ? '#1e1c19' : '#ffffff'}
          stroke={dark ? '#3d3632' : '#ddd5cb'}
          strokeWidth={2}
        />

        {/* Core text */}
        <text
          x={cx}
          y={cy - 2}
          textAnchor="middle"
          dominantBaseline="middle"
          fontSize={16}
          fontFamily="IBM Plex Mono"
          fontWeight={600}
          fill={dark ? '#e8e2d8' : '#1a1614'}
        >
          {`core ${coreCount}`}
        </text>
      </svg>

      {/* Legend */}
      <div className="flex flex-wrap justify-center gap-3 mt-2">
        {petals.map(p => (
          <div key={p.name} className="flex items-center gap-1.5 text-xs font-mono">
            <div
              className="w-2.5 h-2.5 rounded-full"
              style={{ background: p.color }}
            />
            <span className={dark ? 'text-dark-muted' : 'text-ink-muted'}>
              {p.name}: {p.uniqueCount} unique / {p.totalCount} total
            </span>
          </div>
        ))}
      </div>

      <ExportButtons svgRef={svgRef} filename="flower-plot" dark={dark} />
    </div>
  );
}
