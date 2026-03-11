import { useRef, useState, useCallback } from 'react';
import { Upload, FlaskConical, Trash2, Plus, X } from 'lucide-react';
import { DEMO_DATASETS } from '../utils/demoData';

type InputMode = 'two-column' | 'by-set' | 'by-counts' | 'count-matrix' | 'binary-matrix';

interface SetEntry {
  name: string;
  elements: string;
}

interface DataInputProps {
  rawData: string;
  onDataChange: (data: string) => void;
  dark: boolean;
}

/** Convert by-set entries to two-column TSV format */
function setsToTSV(sets: SetEntry[]): string {
  const lines: string[] = ['Element\tSet'];
  for (const s of sets) {
    const name = s.name.trim() || 'Unnamed';
    const elements = s.elements
      .split(/[\n,]+/)
      .map((e) => e.trim())
      .filter(Boolean);
    for (const el of elements) {
      lines.push(`${el}\t${name}`);
    }
  }
  return lines.length > 1 ? lines.join('\n') : '';
}

/** Generate all intersection region keys for n sets (2-4) */
function getIntersectionKeys(setNames: string[]): { key: string; label: string; sets: number[] }[] {
  const n = setNames.length;
  const regions: { key: string; label: string; sets: number[] }[] = [];

  // Generate all non-empty subsets
  for (let mask = 1; mask < (1 << n); mask++) {
    const indices: number[] = [];
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) indices.push(i);
    }
    const names = indices.map((i) => setNames[i]);
    const label = indices.length === 1 ? `${names[0]} only` : names.join(' \u2229 ');
    regions.push({ key: String(mask), label, sets: indices });
  }

  // Sort: single sets first, then pairs, then larger, each group alphabetically
  regions.sort((a, b) => {
    if (a.sets.length !== b.sets.length) return a.sets.length - b.sets.length;
    return a.label.localeCompare(b.label);
  });

  return regions;
}

/** Convert counts to two-column TSV with synthetic element names */
function countsToTSV(
  setNames: string[],
  counts: Record<string, number>,
): string {
  const regions = getIntersectionKeys(setNames);
  const lines: string[] = ['Element\tSet'];
  let elementCounter = 1;

  for (const region of regions) {
    const count = counts[region.key] || 0;
    // For "A only" region with sets [0], element belongs ONLY to set 0
    // For "A intersect B" with sets [0,1], element belongs to both set 0 and set 1
    for (let i = 0; i < count; i++) {
      const elName = `el_${elementCounter++}`;
      for (const setIdx of region.sets) {
        lines.push(`${elName}\t${setNames[setIdx]}`);
      }
    }
  }

  return lines.length > 1 ? lines.join('\n') : '';
}

/**
 * Convert a pairwise count matrix to two-column TSV.
 * The matrix holds:
 *   - diagonal[i]: total size of set i
 *   - cell[i][j] (i<j): overlap count between set i and set j
 *
 * We use inclusion-exclusion to derive the "only" counts and intersection counts,
 * then generate synthetic elements.
 */
function countMatrixToTSV(
  setNames: string[],
  matrix: number[][],
): string {
  const n = setNames.length;
  const lines: string[] = ['Element\tSet'];
  let counter = 1;

  if (n === 2) {
    const sizeA = matrix[0][0];
    const sizeB = matrix[1][1];
    const ab = matrix[0][1];
    const onlyA = sizeA - ab;
    const onlyB = sizeB - ab;

    for (let i = 0; i < onlyA; i++) {
      lines.push(`el_${counter++}\t${setNames[0]}`);
    }
    for (let i = 0; i < onlyB; i++) {
      lines.push(`el_${counter++}\t${setNames[1]}`);
    }
    for (let i = 0; i < ab; i++) {
      const name = `el_${counter++}`;
      lines.push(`${name}\t${setNames[0]}`);
      lines.push(`${name}\t${setNames[1]}`);
    }
  } else if (n === 3) {
    // For 3 sets we need 7 regions. We only have pairwise overlaps,
    // so we assume triple overlap = 0 unless the numbers force it.
    // |A∩B| = matrix[0][1], |A∩C| = matrix[0][2], |B∩C| = matrix[1][2]
    // Use: abc = max(0, |A∩B| + |A∩C| + |B∩C| - |A| - |B| - |C| + ?)
    // Since we don't have the triple count, assume abc = 0.
    const sA = matrix[0][0], sB = matrix[1][1], sC = matrix[2][2];
    const ab = matrix[0][1], ac = matrix[0][2], bc = matrix[1][2];
    const abc = 0;
    const abOnly = ab - abc;
    const acOnly = ac - abc;
    const bcOnly = bc - abc;
    const onlyA = sA - abOnly - acOnly - abc;
    const onlyB = sB - abOnly - bcOnly - abc;
    const onlyC = sC - acOnly - bcOnly - abc;

    const emit = (count: number, sets: number[]) => {
      for (let i = 0; i < Math.max(0, count); i++) {
        const name = `el_${counter++}`;
        for (const s of sets) lines.push(`${name}\t${setNames[s]}`);
      }
    };
    emit(onlyA, [0]);
    emit(onlyB, [1]);
    emit(onlyC, [2]);
    emit(abOnly, [0, 1]);
    emit(acOnly, [0, 2]);
    emit(bcOnly, [1, 2]);
    emit(abc, [0, 1, 2]);
  } else if (n === 4) {
    // For 4 sets, similar logic with pairwise overlaps; assume all higher-order = 0.
    const sizes = [matrix[0][0], matrix[1][1], matrix[2][2], matrix[3][3]];
    const pairs: [number, number, number][] = [];
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        pairs.push([i, j, matrix[i][j]]);
      }
    }
    // Each element in pair overlap (i,j) is assigned to both sets
    // "only" count for set i = size[i] - sum of overlaps involving i
    const overlapSums = [0, 0, 0, 0];
    for (const [i, j, c] of pairs) {
      overlapSums[i] += c;
      overlapSums[j] += c;
    }

    const emit = (count: number, sets: number[]) => {
      for (let k = 0; k < Math.max(0, count); k++) {
        const name = `el_${counter++}`;
        for (const s of sets) lines.push(`${name}\t${setNames[s]}`);
      }
    };

    // Emit pairwise overlaps
    for (const [i, j, c] of pairs) {
      emit(c, [i, j]);
    }
    // Emit "only" elements
    for (let i = 0; i < n; i++) {
      emit(sizes[i] - overlapSums[i], [i]);
    }
  }

  return lines.length > 1 ? lines.join('\n') : '';
}

/** Convert a binary presence/absence matrix (TSV text) to two-column TSV */
function binaryMatrixToTSV(text: string): string {
  const rows = text.trim().split('\n').map((r) => r.split('\t'));
  if (rows.length < 2) return '';

  const header = rows[0];
  if (header.length < 2) return '';

  const setNames = header.slice(1);
  const lines: string[] = ['Element\tSet'];

  for (let r = 1; r < rows.length; r++) {
    const cols = rows[r];
    const element = cols[0]?.trim();
    if (!element) continue;
    for (let c = 1; c < cols.length; c++) {
      const val = cols[c]?.trim();
      if (val === '1') {
        const setName = setNames[c - 1]?.trim();
        if (setName) lines.push(`${element}\t${setName}`);
      }
    }
  }

  return lines.length > 1 ? lines.join('\n') : '';
}

export function DataInput({ rawData, onDataChange, dark }: DataInputProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const binaryFileRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<InputMode>('two-column');
  const [isDragOver, setIsDragOver] = useState(false);

  // By-set state
  const [setEntries, setSetEntries] = useState<SetEntry[]>([
    { name: 'Set A', elements: '' },
    { name: 'Set B', elements: '' },
  ]);

  // By-counts state
  const [countSetNames, setCountSetNames] = useState<string[]>(['A', 'B', 'C']);
  const [counts, setCounts] = useState<Record<string, number>>({});

  // Count-matrix state
  const [matrixSetNames, setMatrixSetNames] = useState<string[]>(['A', 'B']);
  const [matrix, setMatrix] = useState<number[][]>(() => {
    const m = Array.from({ length: 2 }, () => Array.from({ length: 2 }, () => 0));
    return m;
  });

  // Binary-matrix state
  const [binaryText, setBinaryText] = useState('');

  const handleFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      setMode('two-column');
      onDataChange(text);
    };
    reader.readAsText(file);
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    handleFile(file);
  };

  // Drag-and-drop handlers
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setIsDragOver(false);
      const file = e.dataTransfer.files?.[0];
      if (file) handleFile(file);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // By-set helpers
  const updateSetEntry = (index: number, field: keyof SetEntry, value: string) => {
    const updated = [...setEntries];
    updated[index] = { ...updated[index], [field]: value };
    setSetEntries(updated);
  };

  const addSet = () => {
    const nextLetter = String.fromCharCode(65 + setEntries.length);
    setSetEntries([...setEntries, { name: `Set ${nextLetter}`, elements: '' }]);
  };

  const removeSet = (index: number) => {
    if (setEntries.length <= 2) return;
    setSetEntries(setEntries.filter((_, i) => i !== index));
  };

  const submitSets = () => {
    const tsv = setsToTSV(setEntries);
    if (tsv) onDataChange(tsv);
  };

  // By-counts helpers
  const addCountSet = () => {
    if (countSetNames.length >= 4) return;
    const nextLetter = String.fromCharCode(65 + countSetNames.length);
    setCountSetNames([...countSetNames, nextLetter]);
  };

  const removeCountSet = () => {
    if (countSetNames.length <= 2) return;
    setCountSetNames(countSetNames.slice(0, -1));
    // Clear counts that reference the removed set
    const newCounts: Record<string, number> = {};
    const maxMask = 1 << (countSetNames.length - 1);
    for (const [k, v] of Object.entries(counts)) {
      if (Number(k) < maxMask) newCounts[k] = v;
    }
    setCounts(newCounts);
  };

  const updateCountSetName = (index: number, name: string) => {
    const updated = [...countSetNames];
    updated[index] = name;
    setCountSetNames(updated);
  };

  const updateCount = (key: string, value: string) => {
    const num = parseInt(value, 10);
    setCounts({ ...counts, [key]: isNaN(num) ? 0 : Math.max(0, num) });
  };

  const submitCounts = () => {
    const tsv = countsToTSV(countSetNames, counts);
    if (tsv) onDataChange(tsv);
  };

  // Count-matrix helpers
  const resizeMatrix = (newNames: string[]) => {
    const n = newNames.length;
    const m = Array.from({ length: n }, (_, r) =>
      Array.from({ length: n }, (_, c) =>
        r < matrix.length && c < matrix.length ? matrix[r][c] : 0,
      ),
    );
    setMatrixSetNames(newNames);
    setMatrix(m);
  };

  const addMatrixSet = () => {
    if (matrixSetNames.length >= 4) return;
    const nextLetter = String.fromCharCode(65 + matrixSetNames.length);
    resizeMatrix([...matrixSetNames, nextLetter]);
  };

  const removeMatrixSet = () => {
    if (matrixSetNames.length <= 2) return;
    resizeMatrix(matrixSetNames.slice(0, -1));
  };

  const updateMatrixSetName = (index: number, name: string) => {
    const updated = [...matrixSetNames];
    updated[index] = name;
    setMatrixSetNames(updated);
  };

  const updateMatrixCell = (row: number, col: number, value: string) => {
    const num = parseInt(value, 10);
    const val = isNaN(num) ? 0 : Math.max(0, num);
    const newMatrix = matrix.map((r) => [...r]);
    newMatrix[row][col] = val;
    // Mirror for off-diagonal
    if (row !== col) {
      newMatrix[col][row] = val;
    }
    setMatrix(newMatrix);
  };

  const submitMatrix = () => {
    const tsv = countMatrixToTSV(matrixSetNames, matrix);
    if (tsv) onDataChange(tsv);
  };

  // Binary-matrix helpers
  const handleBinaryFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      setBinaryText(text);
    };
    reader.readAsText(file);
  };

  const submitBinaryMatrix = () => {
    const tsv = binaryMatrixToTSV(binaryText);
    if (tsv) onDataChange(tsv);
  };

  const tabBtn = (tabMode: InputMode, label: string) => (
    <button
      onClick={() => setMode(tabMode)}
      className={`px-4 py-2 text-sm font-medium rounded-t-lg transition-all cursor-pointer border-b-2
        ${mode === tabMode
          ? dark
            ? 'bg-dark-card text-dark-text border-accent'
            : 'bg-white text-ink border-accent'
          : dark
            ? 'bg-dark-surface text-dark-muted border-transparent hover:text-dark-text'
            : 'bg-parchment text-ink-muted border-transparent hover:text-ink'
        }`}
    >
      {label}
    </button>
  );

  const inputCls = (extra = '') =>
    `rounded-lg border p-2 font-mono text-sm transition-colors outline-none ${extra}
    ${dark
      ? 'bg-dark-surface border-dark-rule text-dark-text placeholder:text-dark-muted focus:border-accent'
      : 'bg-cream border-rule text-ink placeholder:text-ink-faint focus:border-accent'
    }`;

  return (
    <div className={`rounded-xl border p-5 ${dark ? 'bg-dark-card border-dark-rule' : 'bg-white border-rule'}`}>
      {/* Header with demo buttons */}
      <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
        <h3 className="font-display text-lg tracking-tight">Data Input</h3>
        <div className="flex gap-2 flex-wrap">
          {Object.entries(DEMO_DATASETS).map(([name, data]) => (
            <button
              key={name}
              onClick={() => {
                setMode('two-column');
                onDataChange(data);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono font-medium transition-all cursor-pointer
                ${dark
                  ? 'bg-dark-surface text-dark-text hover:bg-dark-rule border border-dark-rule'
                  : 'bg-parchment text-ink-light hover:bg-rule border border-rule'}`}
            >
              <FlaskConical size={12} />
              {name}
            </button>
          ))}
        </div>
      </div>

      {/* Mode tabs */}
      <div className="flex gap-1 mb-3 flex-wrap">
        {tabBtn('two-column', 'Two-column')}
        {tabBtn('by-set', 'By set')}
        {tabBtn('by-counts', 'By counts')}
        {tabBtn('count-matrix', 'Count matrix')}
        {tabBtn('binary-matrix', 'Binary matrix')}
      </div>

      {/* Two-column mode */}
      {mode === 'two-column' && (
        <div className="flex gap-3">
          <div
            className={`flex-1 relative ${isDragOver ? 'ring-2 ring-accent rounded-lg' : ''}`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
          >
            <textarea
              value={rawData}
              onChange={(e) => onDataChange(e.target.value)}
              placeholder={`Paste two-column TSV data here, or drag & drop a file...\n\nElement\\tSet\nGeneA\\tGroup1\nGeneB\\tGroup1\nGeneA\\tGroup2`}
              className={`w-full min-h-[120px] max-h-[200px] rounded-lg border p-3 font-mono text-sm resize-y transition-colors
                ${dark
                  ? 'bg-dark-surface border-dark-rule text-dark-text placeholder:text-dark-muted focus:border-accent'
                  : 'bg-cream border-rule text-ink placeholder:text-ink-faint focus:border-accent'
                } outline-none`}
            />
            {isDragOver && (
              <div className="absolute inset-0 bg-accent/10 rounded-lg flex items-center justify-center pointer-events-none">
                <span className={`text-sm font-medium ${dark ? 'text-accent' : 'text-accent'}`}>
                  Drop file here
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2 justify-center">
            <input type="file" ref={fileRef} onChange={handleFileInput} accept=".txt,.tsv,.csv" className="hidden" />
            <button
              onClick={() => fileRef.current?.click()}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all cursor-pointer
                ${dark
                  ? 'bg-accent text-white hover:bg-accent/80'
                  : 'bg-accent text-white hover:bg-accent/90'}`}
            >
              <Upload size={14} />
              Upload
            </button>
            <button
              onClick={() => onDataChange('')}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all cursor-pointer
                ${dark
                  ? 'bg-dark-surface text-dark-muted hover:text-dark-text border border-dark-rule'
                  : 'bg-parchment text-ink-muted hover:text-ink border border-rule'}`}
            >
              <Trash2 size={14} />
              Clear
            </button>
          </div>
        </div>
      )}

      {/* By-set mode */}
      {mode === 'by-set' && (
        <div className="space-y-3">
          <p className={`text-xs ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}>
            Enter elements for each set (one per line, or comma-separated). Click "Apply" to generate the diagram.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {setEntries.map((entry, i) => (
              <div key={i} className={`rounded-lg border p-3 ${dark ? 'border-dark-rule' : 'border-rule'}`}>
                <div className="flex items-center gap-2 mb-2">
                  <input
                    value={entry.name}
                    onChange={(e) => updateSetEntry(i, 'name', e.target.value)}
                    className={`${inputCls('flex-1')} text-xs font-semibold`}
                    placeholder="Set name"
                  />
                  {setEntries.length > 2 && (
                    <button
                      onClick={() => removeSet(i)}
                      className={`p-1 rounded transition-colors cursor-pointer
                        ${dark ? 'text-dark-muted hover:text-red-400' : 'text-ink-muted hover:text-red-500'}`}
                      title="Remove set"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
                <textarea
                  value={entry.elements}
                  onChange={(e) => updateSetEntry(i, 'elements', e.target.value)}
                  placeholder={`gene1\ngene2\ngene3`}
                  className={`${inputCls('w-full')} min-h-[80px] max-h-[150px] resize-y`}
                />
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <button
              onClick={addSet}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all cursor-pointer
                ${dark
                  ? 'bg-dark-surface text-dark-text hover:bg-dark-rule border border-dark-rule'
                  : 'bg-parchment text-ink-light hover:bg-rule border border-rule'}`}
            >
              <Plus size={12} />
              Add set
            </button>
            <button
              onClick={submitSets}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-accent text-white hover:bg-accent/90 transition-all cursor-pointer"
            >
              Apply
            </button>
            <button
              onClick={() => {
                setSetEntries([
                  { name: 'Set A', elements: '' },
                  { name: 'Set B', elements: '' },
                ]);
                onDataChange('');
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer
                ${dark
                  ? 'bg-dark-surface text-dark-muted hover:text-dark-text border border-dark-rule'
                  : 'bg-parchment text-ink-muted hover:text-ink border border-rule'}`}
            >
              <Trash2 size={14} />
              Clear
            </button>
          </div>
        </div>
      )}

      {/* By-counts mode */}
      {mode === 'by-counts' && (
        <div className="space-y-3">
          <p className={`text-xs ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}>
            Name your sets and type the count for each intersection region. Supports 2-4 sets. Click "Apply" to generate.
          </p>

          {/* Set name inputs */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-xs font-medium ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}>Sets:</span>
            {countSetNames.map((name, i) => (
              <input
                key={i}
                value={name}
                onChange={(e) => updateCountSetName(i, e.target.value)}
                className={`${inputCls()} w-20 text-center text-xs`}
                placeholder={`Set ${i + 1}`}
              />
            ))}
            {countSetNames.length < 4 && (
              <button
                onClick={addCountSet}
                className={`p-1.5 rounded transition-colors cursor-pointer
                  ${dark ? 'text-dark-muted hover:text-dark-text' : 'text-ink-muted hover:text-ink'}`}
                title="Add set"
              >
                <Plus size={14} />
              </button>
            )}
            {countSetNames.length > 2 && (
              <button
                onClick={removeCountSet}
                className={`p-1.5 rounded transition-colors cursor-pointer
                  ${dark ? 'text-dark-muted hover:text-red-400' : 'text-ink-muted hover:text-red-500'}`}
                title="Remove last set"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Intersection count fields */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {getIntersectionKeys(countSetNames).map((region) => (
              <div
                key={region.key}
                className={`rounded-lg border p-2 ${dark ? 'border-dark-rule' : 'border-rule'}`}
              >
                <label className={`block text-xs mb-1 truncate ${dark ? 'text-dark-muted' : 'text-ink-muted'}`} title={region.label}>
                  {region.label}
                </label>
                <input
                  type="number"
                  min={0}
                  value={counts[region.key] || ''}
                  onChange={(e) => updateCount(region.key, e.target.value)}
                  placeholder="0"
                  className={`${inputCls('w-full')} text-center`}
                />
              </div>
            ))}
          </div>

          <div className="flex gap-2">
            <button
              onClick={submitCounts}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-accent text-white hover:bg-accent/90 transition-all cursor-pointer"
            >
              Apply
            </button>
            <button
              onClick={() => {
                setCounts({});
                onDataChange('');
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer
                ${dark
                  ? 'bg-dark-surface text-dark-muted hover:text-dark-text border border-dark-rule'
                  : 'bg-parchment text-ink-muted hover:text-ink border border-rule'}`}
            >
              <Trash2 size={14} />
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Count-matrix mode (Euler) */}
      {mode === 'count-matrix' && (
        <div className="space-y-3">
          <p className={`text-xs ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}>
            Enter pairwise overlap counts between sets. Diagonal cells are the total size of each set.
            Off-diagonal cells are the overlap between the row and column sets. Supports 2-4 sets.
          </p>

          {/* Set name inputs */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-xs font-medium ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}>Sets:</span>
            {matrixSetNames.map((name, i) => (
              <input
                key={i}
                value={name}
                onChange={(e) => updateMatrixSetName(i, e.target.value)}
                className={`${inputCls()} w-20 text-center text-xs`}
                placeholder={`Set ${i + 1}`}
              />
            ))}
            {matrixSetNames.length < 4 && (
              <button
                onClick={addMatrixSet}
                className={`p-1.5 rounded transition-colors cursor-pointer
                  ${dark ? 'text-dark-muted hover:text-dark-text' : 'text-ink-muted hover:text-ink'}`}
                title="Add set"
              >
                <Plus size={14} />
              </button>
            )}
            {matrixSetNames.length > 2 && (
              <button
                onClick={removeMatrixSet}
                className={`p-1.5 rounded transition-colors cursor-pointer
                  ${dark ? 'text-dark-muted hover:text-red-400' : 'text-ink-muted hover:text-red-500'}`}
                title="Remove last set"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Matrix grid */}
          <div className="overflow-x-auto">
            <table className={`font-mono text-xs border-collapse ${dark ? 'text-dark-text' : 'text-ink'}`}>
              <thead>
                <tr>
                  <th className="p-1" />
                  {matrixSetNames.map((name, i) => (
                    <th
                      key={i}
                      className={`p-1 text-center font-semibold min-w-[72px] ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}
                    >
                      {name || `Set ${i + 1}`}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {matrixSetNames.map((rowName, r) => (
                  <tr key={r}>
                    <td
                      className={`p-1 text-right font-semibold pr-2 ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}
                    >
                      {rowName || `Set ${r + 1}`}
                    </td>
                    {matrixSetNames.map((_, c) => {
                      // Only show upper triangle and diagonal; mirror the rest
                      const isEditable = r <= c;
                      const cellValue = matrix[r]?.[c] ?? 0;
                      return (
                        <td key={c} className="p-1">
                          <input
                            type="number"
                            min={0}
                            value={cellValue || ''}
                            onChange={(e) => updateMatrixCell(r, c, e.target.value)}
                            readOnly={!isEditable}
                            placeholder={r === c ? 'size' : '0'}
                            title={
                              r === c
                                ? `Total size of ${rowName}`
                                : `Overlap: ${rowName} ∩ ${matrixSetNames[c]}`
                            }
                            className={`${inputCls('w-[72px]')} text-center ${
                              r === c
                                ? dark
                                  ? 'bg-accent/10 font-semibold'
                                  : 'bg-accent/5 font-semibold'
                                : !isEditable
                                  ? dark
                                    ? 'bg-dark-card cursor-default opacity-50'
                                    : 'bg-parchment cursor-default opacity-50'
                                  : ''
                            }`}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex gap-2">
            <button
              onClick={submitMatrix}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-accent text-white hover:bg-accent/90 transition-all cursor-pointer"
            >
              Apply
            </button>
            <button
              onClick={() => {
                const n = matrixSetNames.length;
                setMatrix(Array.from({ length: n }, () => Array.from({ length: n }, () => 0)));
                onDataChange('');
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer
                ${dark
                  ? 'bg-dark-surface text-dark-muted hover:text-dark-text border border-dark-rule'
                  : 'bg-parchment text-ink-muted hover:text-ink border border-rule'}`}
            >
              <Trash2 size={14} />
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Binary-matrix mode (UpSet) */}
      {mode === 'binary-matrix' && (
        <div className="space-y-3">
          <p className={`text-xs ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}>
            Paste or upload a tab-separated binary presence/absence matrix. First row is the header
            (Element, Set1, Set2, ...). Each subsequent row has an element name followed by 1 or 0 for membership.
          </p>

          <textarea
            value={binaryText}
            onChange={(e) => setBinaryText(e.target.value)}
            placeholder={`Element\tSetA\tSetB\tSetC\ngene1\t1\t1\t0\ngene2\t0\t1\t1\ngene3\t1\t0\t1`}
            className={`w-full min-h-[120px] max-h-[200px] rounded-lg border p-3 font-mono text-xs resize-y transition-colors
              ${dark
                ? 'bg-dark-surface border-dark-rule text-dark-text placeholder:text-dark-muted focus:border-accent'
                : 'bg-cream border-rule text-ink placeholder:text-ink-faint focus:border-accent'
              } outline-none`}
          />

          <div className="flex gap-2 flex-wrap">
            <input
              type="file"
              ref={binaryFileRef}
              onChange={handleBinaryFile}
              accept=".txt,.tsv,.csv"
              className="hidden"
            />
            <button
              onClick={() => binaryFileRef.current?.click()}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer
                ${dark
                  ? 'bg-dark-surface text-dark-text hover:bg-dark-rule border border-dark-rule'
                  : 'bg-parchment text-ink-light hover:bg-rule border border-rule'}`}
            >
              <Upload size={14} />
              Upload file
            </button>
            <button
              onClick={submitBinaryMatrix}
              className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-accent text-white hover:bg-accent/90 transition-all cursor-pointer"
            >
              Apply
            </button>
            <button
              onClick={() => {
                setBinaryText('');
                onDataChange('');
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer
                ${dark
                  ? 'bg-dark-surface text-dark-muted hover:text-dark-text border border-dark-rule'
                  : 'bg-parchment text-ink-muted hover:text-ink border border-rule'}`}
            >
              <Trash2 size={14} />
              Clear
            </button>
          </div>
        </div>
      )}

      {rawData && (
        <div className={`mt-3 text-xs font-mono ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}>
          {rawData.trim().split('\n').length - 1} data rows detected
        </div>
      )}
    </div>
  );
}
