import { useState } from 'react';
import { Settings, ChevronDown, ChevronUp, RotateCcw, Link, Unlink } from 'lucide-react';
import { useCustomization } from '../contexts/CustomizationContext';

const FONT_OPTIONS = [
  'DM Serif Display',
  'IBM Plex Mono',
  'Source Sans 3',
  'Georgia',
  'Helvetica',
  'Times New Roman',
];

const SET_LABELS = ['Set 1', 'Set 2', 'Set 3', 'Set 4', 'Set 5', 'Set 6'];

interface CustomizationPanelProps {
  dark: boolean;
}

export function CustomizationPanel({ dark }: CustomizationPanelProps) {
  const [open, setOpen] = useState(false);
  const {
    fontFamily,
    fontSize,
    setColors,
    imageWidth,
    imageHeight,
    aspectLocked,
    setFontFamily,
    setFontSize,
    setSetColor,
    setImageWidth,
    setImageHeight,
    setAspectLocked,
    resetColors,
  } = useCustomization();

  const cardBg = dark ? 'bg-dark-card border-dark-rule' : 'bg-white border-rule';
  const mutedText = dark ? 'text-dark-muted' : 'text-ink-muted';
  const inputCls = `rounded-lg border px-2 py-1.5 font-mono text-xs transition-colors outline-none ${
    dark
      ? 'bg-dark-surface border-dark-rule text-dark-text focus:border-accent'
      : 'bg-cream border-rule text-ink focus:border-accent'
  }`;
  const sectionTitle = `text-[11px] font-mono font-semibold uppercase tracking-wider ${mutedText}`;

  return (
    <div className="animate-fade-in-up">
      {/* Toggle button */}
      <button
        onClick={() => setOpen(v => !v)}
        className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg font-mono text-xs font-medium
          transition-all cursor-pointer border
          ${dark
            ? 'bg-dark-surface border-dark-rule text-dark-text hover:bg-dark-card'
            : 'bg-parchment border-rule text-ink hover:bg-white'
          }`}
      >
        <Settings size={14} />
        Customize
        {open ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
      </button>

      {/* Panel content */}
      {open && (
        <div className={`mt-3 rounded-xl border p-5 ${cardBg} space-y-5`}>
          {/* --- Font Settings --- */}
          <div className="space-y-3">
            <h4 className={sectionTitle}>Font Settings</h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Font family */}
              <div className="space-y-1">
                <label className={`block text-xs ${mutedText}`}>Family</label>
                <select
                  value={fontFamily}
                  onChange={e => setFontFamily(e.target.value)}
                  className={`${inputCls} w-full cursor-pointer`}
                  style={{ fontFamily }}
                >
                  {FONT_OPTIONS.map(f => (
                    <option key={f} value={f} style={{ fontFamily: f }}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>

              {/* Font size */}
              <div className="space-y-1">
                <label className={`block text-xs ${mutedText}`}>
                  Size: <span className="font-semibold">{fontSize}px</span>
                </label>
                <input
                  type="range"
                  min={8}
                  max={24}
                  step={1}
                  value={fontSize}
                  onChange={e => setFontSize(Number(e.target.value))}
                  className="w-full accent-accent cursor-pointer"
                />
                <div className={`flex justify-between text-[10px] ${mutedText}`}>
                  <span>8px</span>
                  <span>24px</span>
                </div>
              </div>
            </div>
          </div>

          {/* --- Color Settings --- */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className={sectionTitle}>Set Colors</h4>
              <button
                onClick={resetColors}
                className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-mono
                  transition-all cursor-pointer
                  ${dark
                    ? 'text-dark-muted hover:text-dark-text hover:bg-dark-surface'
                    : 'text-ink-muted hover:text-ink hover:bg-parchment'
                  }`}
              >
                <RotateCcw size={10} />
                Reset to defaults
              </button>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
              {setColors.map((color, i) => (
                <div key={i} className="flex flex-col items-center gap-1.5">
                  <label className={`text-[10px] font-mono ${mutedText}`}>{SET_LABELS[i]}</label>
                  <input
                    type="color"
                    value={color}
                    onChange={e => setSetColor(i, e.target.value)}
                    className="w-8 h-8 rounded-lg cursor-pointer border-0 p-0"
                  />
                  <span className={`text-[9px] font-mono ${mutedText}`}>{color}</span>
                </div>
              ))}
            </div>
          </div>

          {/* --- Image Dimensions --- */}
          <div className="space-y-3">
            <h4 className={sectionTitle}>Image Dimensions</h4>

            <div className="flex items-end gap-3 flex-wrap">
              {/* Width */}
              <div className="space-y-1">
                <label className={`block text-xs ${mutedText}`}>Width (px)</label>
                <input
                  type="number"
                  min={200}
                  max={4000}
                  value={imageWidth}
                  onChange={e => setImageWidth(Number(e.target.value) || 200)}
                  className={`${inputCls} w-24 text-center`}
                />
              </div>

              {/* Lock toggle */}
              <button
                onClick={() => setAspectLocked(!aspectLocked)}
                className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-mono transition-all cursor-pointer border mb-0.5
                  ${aspectLocked
                    ? 'border-accent text-accent bg-accent/10'
                    : dark
                      ? 'border-dark-rule text-dark-muted hover:text-dark-text'
                      : 'border-rule text-ink-muted hover:text-ink'
                  }`}
                title={aspectLocked ? 'Unlock aspect ratio' : 'Lock aspect ratio'}
              >
                {aspectLocked ? <Link size={12} /> : <Unlink size={12} />}
              </button>

              {/* Height */}
              <div className="space-y-1">
                <label className={`block text-xs ${mutedText}`}>Height (px)</label>
                <input
                  type="number"
                  min={200}
                  max={4000}
                  value={imageHeight}
                  onChange={e => setImageHeight(Number(e.target.value) || 200)}
                  className={`${inputCls} w-24 text-center`}
                />
              </div>

              {/* Aspect info */}
              {aspectLocked && (
                <span className={`text-[10px] font-mono mb-1 ${mutedText}`}>
                  Ratio locked
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
