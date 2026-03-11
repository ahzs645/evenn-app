import { useMemo, useState, useRef } from 'react';
import type { ParsedData } from '../utils/setOperations';
import { computeAllIntersections, SET_COLORS } from '../utils/setOperations';
import { ExportButtons } from './ExportButtons.tsx';

interface Props {
  data: ParsedData;
  dark: boolean;
}

export function UpSetPlot({ data, dark }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [showEmpty, setShowEmpty] = useState(false);
  const [sortBy, setSortBy] = useState<'size' | 'degree'>('size');

  const { setNames, sets } = data;

  const intersections = useMemo(() => {
    let results = computeAllIntersections(data);
    if (sortBy === 'degree') {
      results = [...results].sort((a, b) => a.sets.length - b.sets.length || b.count - a.count);
    }
    return results;
  }, [data, sortBy]);

  const maxSetSize = useMemo(() =>
    Math.max(...setNames.map(n => sets.get(n)!.size), 1),
    [setNames, sets]
  );

  const maxIntersection = useMemo(() =>
    Math.max(...intersections.map(i => i.count), 1),
    [intersections]
  );

  if (setNames.length < 2) {
    return (
      <div className={`text-center py-12 ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}>
        <p className="font-display text-xl mb-2">Need at least 2 sets</p>
        <p className="text-sm">Load data with 2+ groups for an UpSet plot.</p>
      </div>
    );
  }

  const barW = 32;
  const gap = 4;
  const dotR = 6;
  const setBarMaxW = 180;
  const matrixLeft = setBarMaxW + 80;
  const topBarMaxH = 200;
  const matrixTop = topBarMaxH + 40;
  const rowH = barW + gap;
  const colW = barW + gap;
  const totalW = matrixLeft + intersections.length * colW + 40;
  const totalH = matrixTop + setNames.length * rowH + 40;

  return (
    <div className="animate-fade-in-up">
      {/* Controls */}
      <div className="flex gap-4 mb-4 items-center">
        <label className={`flex items-center gap-2 text-sm ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}>
          <input
            type="checkbox"
            checked={showEmpty}
            onChange={() => setShowEmpty(!showEmpty)}
            className="accent-accent"
          />
          Show empty
        </label>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as 'size' | 'degree')}
          className={`text-sm px-2 py-1 rounded border font-mono
            ${dark ? 'bg-dark-surface border-dark-rule text-dark-text' : 'bg-white border-rule text-ink'}`}
        >
          <option value="size">Sort by size</option>
          <option value="degree">Sort by degree</option>
        </select>
      </div>

      <div className="overflow-x-auto">
        <svg ref={svgRef} viewBox={`0 0 ${totalW} ${totalH}`} width={totalW} height={totalH}>
          {/* Set size bars (horizontal, left side) */}
          {setNames.map((name, i) => {
            const size = sets.get(name)!.size;
            const barWidth = (size / maxSetSize) * setBarMaxW;
            const y = matrixTop + i * rowH;
            return (
              <g key={name}>
                <rect
                  x={setBarMaxW - barWidth + 10}
                  y={y + 4}
                  width={barWidth}
                  height={barW - 8}
                  rx={3}
                  fill={SET_COLORS[i % SET_COLORS.length]}
                  opacity={0.8}
                />
                <text
                  x={setBarMaxW - barWidth + 5}
                  y={y + barW / 2 + 1}
                  textAnchor="end"
                  dominantBaseline="middle"
                  fontSize={10}
                  fontFamily="IBM Plex Mono"
                  fontWeight={500}
                  fill={dark ? '#e8e2d8' : '#1a1614'}
                >
                  {size}
                </text>
                {/* Set name */}
                <text
                  x={matrixLeft - 12}
                  y={y + barW / 2 + 1}
                  textAnchor="end"
                  dominantBaseline="middle"
                  fontSize={11}
                  fontFamily="DM Serif Display"
                  fill={dark ? '#e8e2d8' : '#1a1614'}
                >
                  {name}
                </text>
              </g>
            );
          })}

          {/* Intersection columns */}
          {intersections.map((inter, col) => {
            const x = matrixLeft + col * colW + colW / 2;
            const barHeight = (inter.count / maxIntersection) * topBarMaxH;

            return (
              <g key={inter.key}>
                {/* Top bar */}
                <rect
                  x={x - barW / 2 + 4}
                  y={matrixTop - 10 - barHeight}
                  width={barW - 8}
                  height={barHeight}
                  rx={3}
                  fill={inter.sets.length === 1 ? (dark ? '#3d3632' : '#c4bab2') : '#c44536'}
                  opacity={inter.sets.length === 1 ? 0.6 : 0.8}
                />
                {/* Count label */}
                <text
                  x={x}
                  y={matrixTop - 14 - barHeight}
                  textAnchor="middle"
                  fontSize={9}
                  fontFamily="IBM Plex Mono"
                  fontWeight={600}
                  fill={dark ? '#e8e2d8' : '#1a1614'}
                >
                  {inter.count}
                </text>

                {/* Dot matrix */}
                {setNames.map((name, row) => {
                  const dotY = matrixTop + row * rowH + barW / 2;
                  const active = inter.sets.includes(name);
                  return (
                    <circle
                      key={`${col}-${row}`}
                      cx={x}
                      cy={dotY}
                      r={dotR}
                      fill={active ? '#c44536' : (dark ? '#282521' : '#e8e2d8')}
                      stroke={active ? '#c44536' : (dark ? '#3d3632' : '#c4bab2')}
                      strokeWidth={1.5}
                    />
                  );
                })}

                {/* Connecting lines */}
                {(() => {
                  const activeRows = setNames
                    .map((name, row) => ({ name, row }))
                    .filter(({ name }) => inter.sets.includes(name));
                  if (activeRows.length < 2) return null;
                  const minRow = activeRows[0].row;
                  const maxRow = activeRows[activeRows.length - 1].row;
                  return (
                    <line
                      x1={x} y1={matrixTop + minRow * rowH + barW / 2}
                      x2={x} y2={matrixTop + maxRow * rowH + barW / 2}
                      stroke="#c44536"
                      strokeWidth={2}
                    />
                  );
                })()}
              </g>
            );
          })}

          {/* Grid lines */}
          {setNames.map((_, i) => {
            const y = matrixTop + i * rowH + barW / 2;
            return (
              <line
                key={i}
                x1={matrixLeft - 5}
                y1={y}
                x2={matrixLeft + intersections.length * colW}
                y2={y}
                stroke={dark ? '#282521' : '#f0ece4'}
                strokeWidth={1}
              />
            );
          })}
        </svg>
      </div>

      <ExportButtons svgRef={svgRef} filename="upset-plot" dark={dark} />
    </div>
  );
}
