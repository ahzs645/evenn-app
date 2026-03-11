import type { RefObject } from 'react';
import { Download } from 'lucide-react';
import { exportSVG, exportPNG, exportCanvasPNG, exportPDF, exportCanvasPDF } from '../utils/exportUtils.ts';

interface ExportButtonsProps {
  svgRef?: RefObject<SVGSVGElement | null>;
  canvasRef?: RefObject<HTMLCanvasElement | null>;
  filename: string;
  dark: boolean;
}

export function ExportButtons({ svgRef, canvasRef, filename, dark }: ExportButtonsProps) {
  const hasSVG = !!svgRef;

  const handleSVG = () => {
    if (svgRef?.current) {
      exportSVG(svgRef.current, filename);
    }
  };

  const handlePNG = () => {
    if (svgRef?.current) {
      exportPNG(svgRef.current, filename);
    } else if (canvasRef?.current) {
      exportCanvasPNG(canvasRef.current, filename);
    }
  };

  const handlePDF = () => {
    if (svgRef?.current) {
      void exportPDF(svgRef.current, filename);
    } else if (canvasRef?.current) {
      void exportCanvasPDF(canvasRef.current, filename);
    }
  };

  const base = `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-mono text-xs font-medium transition-all cursor-pointer`;
  const variant = dark
    ? 'bg-dark-surface border border-dark-rule text-dark-text hover:bg-dark-rule'
    : 'bg-parchment border border-rule text-ink hover:bg-rule';

  return (
    <div className="flex gap-2 mt-3">
      {hasSVG && (
        <button onClick={handleSVG} className={`${base} ${variant}`}>
          <Download size={12} />
          SVG
        </button>
      )}
      <button onClick={handlePNG} className={`${base} ${variant}`}>
        <Download size={12} />
        PNG
      </button>
      <button onClick={handlePDF} className={`${base} ${variant}`}>
        <Download size={12} />
        PDF
      </button>
    </div>
  );
}
