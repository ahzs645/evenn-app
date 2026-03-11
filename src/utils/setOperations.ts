export interface ParsedData {
  items: Map<string, Set<string>>; // element -> set of groups
  sets: Map<string, Set<string>>; // group -> set of elements
  setNames: string[];
}

export function parseTwoColumnData(raw: string): ParsedData {
  const items = new Map<string, Set<string>>();
  const sets = new Map<string, Set<string>>();
  const setOrder: string[] = [];

  const lines = raw.trim().split('\n');
  if (lines.length < 2) return { items, sets, setNames: [] };

  // Skip header line
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const parts = line.split('\t');
    if (parts.length < 2) continue;
    const element = parts[0].trim();
    const setName = parts[1].trim();
    if (!element || !setName) continue;

    if (!items.has(element)) items.set(element, new Set());
    items.get(element)!.add(setName);

    if (!sets.has(setName)) {
      sets.set(setName, new Set());
      setOrder.push(setName);
    }
    sets.get(setName)!.add(element);
  }

  return { items, sets, setNames: setOrder };
}

export interface IntersectionResult {
  key: string; // e.g. "A&B&C" or "A only"
  sets: string[];
  elements: string[];
  count: number;
}

export function computeAllIntersections(data: ParsedData): IntersectionResult[] {
  const { items, setNames } = data;
  const n = setNames.length;
  const results: IntersectionResult[] = [];

  // For each non-empty subset of sets (bitmask)
  for (let mask = 1; mask < (1 << n); mask++) {
    const includedSets: string[] = [];
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) includedSets.push(setNames[i]);
    }

    // Find elements that belong to EXACTLY these sets
    const elements: string[] = [];
    for (const [element, memberSets] of items) {
      const belongsToAll = includedSets.every(s => memberSets.has(s));
      const belongsToNoneOther = setNames.every(s =>
        includedSets.includes(s) ? true : !memberSets.has(s)
      );
      if (belongsToAll && belongsToNoneOther) {
        elements.push(element);
      }
    }

    if (elements.length > 0) {
      results.push({
        key: includedSets.length === 1 ? `${includedSets[0]} only` : includedSets.join(' ∩ '),
        sets: includedSets,
        elements: elements.sort(),
        count: elements.length,
      });
    }
  }

  return results.sort((a, b) => b.count - a.count);
}

export function computeIntersectionForSets(data: ParsedData, targetSets: string[]): string[] {
  const { items } = data;
  const elements: string[] = [];
  for (const [element, memberSets] of items) {
    if (targetSets.every(s => memberSets.has(s))) {
      elements.push(element);
    }
  }
  return elements.sort();
}

export function computeExclusiveIntersection(data: ParsedData, targetSets: string[]): string[] {
  const { items, setNames } = data;
  const elements: string[] = [];
  for (const [element, memberSets] of items) {
    const belongsToAll = targetSets.every(s => memberSets.has(s));
    const belongsToNoneOther = setNames.every(s =>
      targetSets.includes(s) ? true : !memberSets.has(s)
    );
    if (belongsToAll && belongsToNoneOther) {
      elements.push(element);
    }
  }
  return elements.sort();
}

export function computeJaccard(setA: Set<string>, setB: Set<string>): number {
  const intersection = new Set([...setA].filter(x => setB.has(x)));
  const union = new Set([...setA, ...setB]);
  if (union.size === 0) return 0;
  return intersection.size / union.size;
}

export function randomSampleTest(
  setA: Set<string>,
  setB: Set<string>,
  universeSize: number,
  iterations: number = 1000
): number {
  const actualIntersection = new Set([...setA].filter(x => setB.has(x))).size;
  const allElements = Array.from({ length: universeSize }, (_, i) => i);
  let countGreaterEqual = 0;

  for (let i = 0; i < iterations; i++) {
    // Random sample of size |A|
    const shuffledA = [...allElements].sort(() => Math.random() - 0.5);
    const sampleA = new Set(shuffledA.slice(0, setA.size));
    // Random sample of size |B|
    const shuffledB = [...allElements].sort(() => Math.random() - 0.5);
    const sampleB = new Set(shuffledB.slice(0, setB.size));

    const randomIntersection = [...sampleA].filter(x => sampleB.has(x)).length;
    if (randomIntersection >= actualIntersection) {
      countGreaterEqual++;
    }
  }

  return countGreaterEqual / iterations;
}

export const SET_COLORS = [
  '#e63946', '#457b9d', '#2a9d8f', '#e9c46a', '#f4a261', '#9b5de5',
  '#06d6a0', '#ef476f', '#118ab2', '#ffd166', '#073b4c', '#8338ec',
];
