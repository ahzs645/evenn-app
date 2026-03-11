import { useMemo, useState } from 'react';
import type { ParsedData } from '../utils/setOperations';
import { computeAllIntersections } from '../utils/setOperations';
import { Download, ArrowUpDown } from 'lucide-react';

interface Props {
  data: ParsedData;
  dark: boolean;
}

export function VennCalculator({ data, dark }: Props) {
  const [sortKey, setSortKey] = useState<'count' | 'key' | 'degree'>('count');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [expanded, setExpanded] = useState<string | null>(null);

  const intersections = useMemo(() => {
    return computeAllIntersections(data);
  }, [data]);

  const sorted = useMemo(() => {
    const arr = [...intersections];
    arr.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'count') cmp = a.count - b.count;
      else if (sortKey === 'key') cmp = a.key.localeCompare(b.key);
      else cmp = a.sets.length - b.sets.length;
      return sortDir === 'desc' ? -cmp : cmp;
    });
    return arr;
  }, [intersections, sortKey, sortDir]);

  const toggleSort = (key: typeof sortKey) => {
    if (sortKey === key) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir('desc');
    }
  };

  const downloadCSV = () => {
    const lines = ['Intersection,Degree,Count,Elements'];
    for (const inter of sorted) {
      lines.push(`"${inter.key}",${inter.sets.length},${inter.count},"${inter.elements.join('; ')}"`);
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'venn_intersections.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (data.setNames.length < 2) {
    return (
      <div className={`text-center py-12 ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}>
        <p className="font-display text-xl mb-2">Need at least 2 sets</p>
        <p className="text-sm">Load data to compute intersections.</p>
      </div>
    );
  }

  const totalRegions = sorted.length;
  const totalElements = sorted.reduce((s, i) => s + i.count, 0);

  return (
    <div className="animate-fade-in-up">
      {/* Summary */}
      <div className="flex items-center justify-between mb-4">
        <div className={`text-sm font-mono ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}>
          {totalRegions} non-empty regions, {totalElements} total element-assignments
        </div>
        <button
          onClick={downloadCSV}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer
            ${dark ? 'bg-accent text-white hover:bg-accent/80' : 'bg-accent text-white hover:bg-accent/90'}`}
        >
          <Download size={14} />
          Download CSV
        </button>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className={`w-full text-sm border-collapse ${dark ? 'text-dark-text' : 'text-ink'}`}>
          <thead>
            <tr className={`border-b-2 ${dark ? 'border-dark-rule' : 'border-rule'}`}>
              <th
                onClick={() => toggleSort('key')}
                className="text-left py-2.5 px-3 font-mono text-xs font-semibold cursor-pointer hover:text-accent transition-colors"
              >
                <span className="flex items-center gap-1">
                  Intersection <ArrowUpDown size={10} />
                </span>
              </th>
              <th
                onClick={() => toggleSort('degree')}
                className="text-left py-2.5 px-3 font-mono text-xs font-semibold cursor-pointer hover:text-accent transition-colors"
              >
                <span className="flex items-center gap-1">
                  Degree <ArrowUpDown size={10} />
                </span>
              </th>
              <th
                onClick={() => toggleSort('count')}
                className="text-left py-2.5 px-3 font-mono text-xs font-semibold cursor-pointer hover:text-accent transition-colors"
              >
                <span className="flex items-center gap-1">
                  Count <ArrowUpDown size={10} />
                </span>
              </th>
              <th className="text-left py-2.5 px-3 font-mono text-xs font-semibold">
                Elements
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((inter) => {
              const isExpanded = expanded === inter.key;
              return (
                <tr
                  key={inter.key}
                  onClick={() => setExpanded(isExpanded ? null : inter.key)}
                  className={`border-b cursor-pointer transition-colors
                    ${dark ? 'border-dark-rule hover:bg-dark-surface' : 'border-rule hover:bg-parchment'}
                    ${isExpanded ? (dark ? 'bg-dark-surface' : 'bg-parchment') : ''}`}
                >
                  <td className="py-2.5 px-3 font-mono text-xs font-medium">{inter.key}</td>
                  <td className="py-2.5 px-3 font-mono text-xs">
                    <span className={`inline-block w-6 h-6 rounded-full text-center leading-6 text-[10px] font-bold
                      ${inter.sets.length === data.setNames.length
                        ? 'bg-accent/20 text-accent'
                        : inter.sets.length === 1
                          ? (dark ? 'bg-dark-card text-dark-muted' : 'bg-parchment text-ink-muted')
                          : (dark ? 'bg-dark-rule text-dark-text' : 'bg-rule text-ink')}`}
                    >
                      {inter.sets.length}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-xs font-semibold">
                    {inter.count}
                    {/* Mini bar */}
                    <div className={`mt-1 h-1.5 rounded-full overflow-hidden ${dark ? 'bg-dark-rule' : 'bg-rule'}`} style={{ width: 80 }}>
                      <div
                        className="h-full rounded-full bg-accent"
                        style={{ width: `${(inter.count / (sorted[0]?.count || 1)) * 100}%` }}
                      />
                    </div>
                  </td>
                  <td className="py-2.5 px-3 font-mono text-xs max-w-md">
                    {isExpanded ? (
                      <div className="flex flex-wrap gap-1">
                        {inter.elements.map(el => (
                          <span
                            key={el}
                            className={`inline-block px-1.5 py-0.5 rounded text-[10px]
                              ${dark ? 'bg-dark-card' : 'bg-white border border-rule'}`}
                          >
                            {el}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className={dark ? 'text-dark-muted' : 'text-ink-muted'}>
                        {inter.elements.slice(0, 5).join(', ')}
                        {inter.elements.length > 5 ? `, +${inter.elements.length - 5} more` : ''}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
