import {
  CircleDot, Circle, BarChart3, Flower2, Network, Calculator, TrendingUp, Sun, Moon,
} from 'lucide-react';

export type TabId = 'venn' | 'euler' | 'upset' | 'flower' | 'network' | 'estimate' | 'calculator';

const TABS: { id: TabId; label: string; icon: React.ReactNode }[] = [
  { id: 'venn', label: 'Venn Diagram', icon: <CircleDot size={20} /> },
  { id: 'euler', label: 'Euler Diagram', icon: <Circle size={20} /> },
  { id: 'upset', label: 'UpSet Plot', icon: <BarChart3 size={20} /> },
  { id: 'flower', label: 'Flower Plot', icon: <Flower2 size={20} /> },
  { id: 'network', label: 'Venn Network', icon: <Network size={20} /> },
  { id: 'estimate', label: 'Venn Estimate', icon: <TrendingUp size={20} /> },
  { id: 'calculator', label: 'Calculator', icon: <Calculator size={20} /> },
];

interface SidebarProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  dark: boolean;
  onToggleTheme: () => void;
}

export function Sidebar({ activeTab, onTabChange, dark, onToggleTheme }: SidebarProps) {
  return (
    <aside className={`w-56 shrink-0 h-screen sticky top-0 flex flex-col border-r
      ${dark ? 'bg-dark-surface border-dark-rule' : 'bg-white border-rule'}`}>
      {/* Logo */}
      <div className="px-5 py-5 border-b border-inherit">
        <h1 className="font-display text-2xl tracking-tight">
          <span className="text-accent">E</span>Venn
        </h1>
        <p className={`text-[11px] font-mono mt-0.5 ${dark ? 'text-dark-muted' : 'text-ink-muted'}`}>
          Interactive Set Visualization
        </p>
      </div>

      {/* Nav */}
      <nav className="flex-1 py-3 px-3 space-y-0.5 overflow-y-auto">
        {TABS.map((tab, i) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => onTabChange(tab.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all cursor-pointer
                animate-slide-in
                ${active
                  ? dark
                    ? 'bg-accent/15 text-accent'
                    : 'bg-accent-light text-accent'
                  : dark
                    ? 'text-dark-muted hover:text-dark-text hover:bg-dark-card'
                    : 'text-ink-muted hover:text-ink hover:bg-parchment'
                }`}
              style={{ animationDelay: `${i * 40}ms` }}
            >
              {tab.icon}
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Theme toggle */}
      <div className="px-3 py-4 border-t border-inherit">
        <button
          onClick={onToggleTheme}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all cursor-pointer
            ${dark
              ? 'text-dark-muted hover:text-dark-text hover:bg-dark-card'
              : 'text-ink-muted hover:text-ink hover:bg-parchment'}`}
        >
          {dark ? <Sun size={18} /> : <Moon size={18} />}
          {dark ? 'Light Mode' : 'Dark Mode'}
        </button>
      </div>
    </aside>
  );
}
