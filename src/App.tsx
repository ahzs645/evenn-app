import { useState, useMemo } from 'react';
import { Sidebar } from './components/Sidebar';
import type { TabId } from './components/Sidebar';
import { DataInput } from './components/DataInput';
import { VennDiagram } from './components/VennDiagram';
import { EulerDiagram } from './components/EulerDiagram';
import { UpSetPlot } from './components/UpSetPlot';
import { FlowerPlot } from './components/FlowerPlot';
import { VennNetwork } from './components/VennNetwork';
import { VennEstimate } from './components/VennEstimate';
import { VennCalculator } from './components/VennCalculator';
import { CustomizationPanel } from './components/CustomizationPanel';
import { CustomizationProvider } from './contexts/CustomizationContext';
import { parseTwoColumnData } from './utils/setOperations';
import { useTheme } from './hooks/useTheme';

const TAB_DESCRIPTIONS: Record<TabId, { title: string; desc: string }> = {
  venn: {
    title: 'Interactive Venn Diagram',
    desc: 'Classical overlapping circles for 2–6 sets. Click intersection counts to view element lists.',
  },
  euler: {
    title: 'Euler Diagram',
    desc: 'Area-proportional diagram where circle sizes reflect set sizes. Empty intersections are omitted.',
  },
  upset: {
    title: 'UpSet Plot',
    desc: 'Matrix-based intersection visualization. Ideal for comparing many set combinations at once.',
  },
  flower: {
    title: 'Flower Plot',
    desc: 'Shows core elements shared by all sets and unique elements per set. Best for 3+ sets.',
  },
  network: {
    title: 'Venn Network',
    desc: 'Force-directed graph connecting elements to their parent sets. Drag to explore relationships.',
  },
  estimate: {
    title: 'Venn Estimate',
    desc: 'Statistical significance of pairwise set overlaps using Jaccard similarity and random sampling.',
  },
  calculator: {
    title: 'Venn Calculator',
    desc: 'Compute all non-empty intersection regions with element lists. Export to CSV.',
  },
};

function AppContent() {
  const { dark, toggle } = useTheme();
  const [activeTab, setActiveTab] = useState<TabId>('venn');
  const [rawData, setRawData] = useState('');

  const data = useMemo(() => parseTwoColumnData(rawData), [rawData]);

  const hasData = data.setNames.length >= 2;
  const tabInfo = TAB_DESCRIPTIONS[activeTab];

  return (
    <div className="flex min-h-screen">
      <Sidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        dark={dark}
        onToggleTheme={toggle}
      />

      <main className="flex-1 min-w-0 overflow-y-auto">
        <div className="max-w-5xl mx-auto px-6 py-6 space-y-6">
          {/* Header */}
          <div className="animate-fade-in-up">
            <h2 className="font-display text-3xl tracking-tight">{tabInfo.title}</h2>
            <p className={`text-sm mt-1 max-w-2xl ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}>
              {tabInfo.desc}
            </p>
          </div>

          {/* Customization Panel */}
          <CustomizationPanel dark={dark} />

          {/* Data Input */}
          <DataInput rawData={rawData} onDataChange={setRawData} dark={dark} />

          {/* Data summary */}
          {hasData && (
            <div className={`flex gap-4 text-xs font-mono animate-fade-in-up ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}>
              <span><strong className={dark ? 'text-dark-text' : 'text-ink'}>{data.setNames.length}</strong> sets</span>
              <span className={dark ? 'text-dark-rule' : 'text-rule'}>|</span>
              <span><strong className={dark ? 'text-dark-text' : 'text-ink'}>{data.items.size}</strong> unique elements</span>
              <span className={dark ? 'text-dark-rule' : 'text-rule'}>|</span>
              <span>Sets: {data.setNames.join(', ')}</span>
            </div>
          )}

          {/* Visualization */}
          <div className={`rounded-xl border p-6 min-h-[400px]
            ${dark ? 'bg-dark-card border-dark-rule' : 'bg-white border-rule'}`}>
            {!hasData ? (
              <div className={`flex flex-col items-center justify-center h-80 ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}>
                <div className="font-display text-5xl mb-4 opacity-20">
                  <span className="text-accent">E</span>Venn
                </div>
                <p className="text-sm mb-2">No data loaded yet</p>
                <p className="text-xs opacity-60">
                  Paste two-column TSV data above or click a demo dataset to get started.
                </p>
              </div>
            ) : (
              <>
                {activeTab === 'venn' && <VennDiagram data={data} dark={dark} />}
                {activeTab === 'euler' && <EulerDiagram data={data} dark={dark} />}
                {activeTab === 'upset' && <UpSetPlot data={data} dark={dark} />}
                {activeTab === 'flower' && <FlowerPlot data={data} dark={dark} />}
                {activeTab === 'network' && <VennNetwork data={data} dark={dark} />}
                {activeTab === 'estimate' && <VennEstimate data={data} dark={dark} />}
                {activeTab === 'calculator' && <VennCalculator data={data} dark={dark} />}
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

function App() {
  return (
    <CustomizationProvider>
      <AppContent />
    </CustomizationProvider>
  );
}

export default App;
