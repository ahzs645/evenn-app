import { useMemo, useState, useRef } from 'react';
import type { ParsedData } from '../utils/setOperations';
import { computeJaccard, randomSampleTest } from '../utils/setOperations';
import { ExportButtons } from './ExportButtons.tsx';

interface Props {
  data: ParsedData;
  dark: boolean;
}

export function VennEstimate({ data, dark }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const { setNames, sets, items } = data;
  const [running, setRunning] = useState(false);
  const [pValues, setPValues] = useState<Map<string, number>>(new Map());

  const matrix = useMemo(() => {
    const results: {
      setA: string;
      setB: string;
      sizeA: number;
      sizeB: number;
      intersection: number;
      union: number;
      jaccard: number;
    }[] = [];

    for (let i = 0; i < setNames.length; i++) {
      for (let j = i + 1; j < setNames.length; j++) {
        const a = sets.get(setNames[i])!;
        const b = sets.get(setNames[j])!;
        const inter = [...a].filter(x => b.has(x));
        const uni = new Set([...a, ...b]);
        results.push({
          setA: setNames[i],
          setB: setNames[j],
          sizeA: a.size,
          sizeB: b.size,
          intersection: inter.length,
          union: uni.size,
          jaccard: computeJaccard(a, b),
        });
      }
    }

    return results;
  }, [setNames, sets]);

  const runRandomTest = () => {
    setRunning(true);
    const universeSize = items.size;
    const newPValues = new Map<string, number>();

    // Use setTimeout to not block UI
    setTimeout(() => {
      for (const row of matrix) {
        const a = sets.get(row.setA)!;
        const b = sets.get(row.setB)!;
        const p = randomSampleTest(a, b, universeSize, 1000);
        newPValues.set(`${row.setA}:${row.setB}`, p);
      }
      setPValues(newPValues);
      setRunning(false);
    }, 50);
  };

  const jaccardGrid = useMemo(() => {
    const grid: number[][] = [];
    for (let i = 0; i < setNames.length; i++) {
      grid[i] = [];
      for (let j = 0; j < setNames.length; j++) {
        if (i === j) { grid[i][j] = 1; continue; }
        const a = sets.get(setNames[i])!;
        const b = sets.get(setNames[j])!;
        grid[i][j] = computeJaccard(a, b);
      }
    }
    return grid;
  }, [setNames, sets]);

  if (setNames.length < 2) {
    return (
      <div className={`text-center py-12 ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}>
        <p className="font-display text-xl mb-2">Need at least 2 sets</p>
        <p className="text-sm">Load data to compute set similarity statistics.</p>
      </div>
    );
  }

  const cellSize = Math.min(60, 400 / setNames.length);

  return (
    <div className="animate-fade-in-up space-y-6">
      {/* Heatmap */}
      <div>
        <h3 className="font-display text-lg mb-3">Jaccard Similarity Heatmap</h3>
        <div className="overflow-x-auto">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${setNames.length * cellSize + 100} ${setNames.length * cellSize + 100}`}
            className="max-w-[500px] mx-auto"
          >
            {/* Row/col labels */}
            {setNames.map((name, i) => (
              <g key={name}>
                <text
                  x={80 + i * cellSize + cellSize / 2}
                  y={65}
                  textAnchor="end"
                  fontSize={10}
                  fontFamily="IBM Plex Mono"
                  fill={dark ? '#e8e2d8' : '#1a1614'}
                  transform={`rotate(-45, ${80 + i * cellSize + cellSize / 2}, 65)`}
                >
                  {name}
                </text>
                <text
                  x={75}
                  y={85 + i * cellSize + cellSize / 2}
                  textAnchor="end"
                  dominantBaseline="middle"
                  fontSize={10}
                  fontFamily="IBM Plex Mono"
                  fill={dark ? '#e8e2d8' : '#1a1614'}
                >
                  {name}
                </text>
              </g>
            ))}

            {/* Cells */}
            {jaccardGrid.map((row, i) =>
              row.map((val, j) => {
                const intensity = val;
                const r = Math.round(196 * (1 - intensity) + 196 * intensity);
                const g = Math.round(69 * intensity + 200 * (1 - intensity));
                const b = Math.round(54 * intensity + 200 * (1 - intensity));
                return (
                  <g key={`${i}-${j}`}>
                    <rect
                      x={80 + j * cellSize}
                      y={75 + i * cellSize}
                      width={cellSize - 2}
                      height={cellSize - 2}
                      rx={3}
                      fill={`rgb(${r},${g},${b})`}
                      opacity={0.8}
                    />
                    {cellSize >= 30 && (
                      <text
                        x={80 + j * cellSize + (cellSize - 2) / 2}
                        y={75 + i * cellSize + (cellSize - 2) / 2 + 1}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontSize={8}
                        fontFamily="IBM Plex Mono"
                        fontWeight={600}
                        fill={intensity > 0.5 ? '#fff' : (dark ? '#e8e2d8' : '#1a1614')}
                      >
                        {val.toFixed(2)}
                      </text>
                    )}
                  </g>
                );
              })
            )}
          </svg>
        </div>
        <ExportButtons svgRef={svgRef} filename="venn-estimate-heatmap" dark={dark} />
      </div>

      {/* Detailed table */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-display text-lg">Pairwise Statistics</h3>
          <button
            onClick={runRandomTest}
            disabled={running}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer
              ${running ? 'opacity-50 cursor-not-allowed' : ''}
              ${dark ? 'bg-accent text-white hover:bg-accent/80' : 'bg-accent text-white hover:bg-accent/90'}`}
          >
            {running ? 'Running...' : 'Run Random Sample Test (n=1000)'}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className={`w-full text-sm border-collapse ${dark ? 'text-dark-text' : 'text-ink'}`}>
            <thead>
              <tr className={`border-b-2 ${dark ? 'border-dark-rule' : 'border-rule'}`}>
                {['Set A', 'Set B', '|A|', '|B|', 'A ∩ B', 'A ∪ B', 'Jaccard', 'p-value'].map(h => (
                  <th key={h} className="text-left py-2 px-3 font-mono text-xs font-semibold">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matrix.map((row) => {
                const pKey = `${row.setA}:${row.setB}`;
                const pVal = pValues.get(pKey);
                return (
                  <tr
                    key={pKey}
                    className={`border-b ${dark ? 'border-dark-rule hover:bg-dark-surface' : 'border-rule hover:bg-parchment'} transition-colors`}
                  >
                    <td className="py-2 px-3 font-mono text-xs font-medium">{row.setA}</td>
                    <td className="py-2 px-3 font-mono text-xs font-medium">{row.setB}</td>
                    <td className="py-2 px-3 font-mono text-xs">{row.sizeA}</td>
                    <td className="py-2 px-3 font-mono text-xs">{row.sizeB}</td>
                    <td className="py-2 px-3 font-mono text-xs font-semibold text-accent">{row.intersection}</td>
                    <td className="py-2 px-3 font-mono text-xs">{row.union}</td>
                    <td className="py-2 px-3 font-mono text-xs">
                      <span className={`inline-block px-1.5 py-0.5 rounded ${row.jaccard > 0.3 ? 'bg-accent/20 text-accent font-semibold' : ''}`}>
                        {row.jaccard.toFixed(4)}
                      </span>
                    </td>
                    <td className="py-2 px-3 font-mono text-xs">
                      {pVal !== undefined ? (
                        <span className={pVal < 0.05 ? 'font-semibold text-accent' : ''}>
                          {pVal < 0.001 ? '< 0.001' : pVal.toFixed(3)}
                          {pVal < 0.05 ? ' *' : ''}
                        </span>
                      ) : (
                        <span className={dark ? 'text-dark-muted' : 'text-ink-faint'}>—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
