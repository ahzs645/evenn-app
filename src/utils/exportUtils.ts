/**
 * Universal export utilities for downloading SVG, PNG, and PDF from diagram components.
 */

import { jsPDF } from 'jspdf';

function triggerDownload(url: string, filename: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/**
 * Serialise an SVG element and download it as a .svg file.
 */
export function exportSVG(svgElement: SVGSVGElement, filename: string) {
  const clone = svgElement.cloneNode(true) as SVGSVGElement;

  // Ensure the SVG has xmlns so it is valid as a standalone file
  if (!clone.getAttribute('xmlns')) {
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  }

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(clone);
  const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, filename.endsWith('.svg') ? filename : `${filename}.svg`);
  URL.revokeObjectURL(url);
}

/**
 * Render an SVG element to a canvas and download as a .png file.
 * @param scale  Resolution multiplier (default 2 for retina-quality).
 */
export function exportPNG(svgElement: SVGSVGElement, filename: string, scale = 2) {
  const clone = svgElement.cloneNode(true) as SVGSVGElement;

  if (!clone.getAttribute('xmlns')) {
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  }

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(clone);
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  const img = new Image();
  img.onload = () => {
    // Use the SVG's viewBox or bounding box for dimensions
    const vb = svgElement.viewBox.baseVal;
    const width = vb.width || svgElement.getBoundingClientRect().width;
    const height = vb.height || svgElement.getBoundingClientRect().height;

    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;

    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const pngUrl = URL.createObjectURL(blob);
      triggerDownload(pngUrl, filename.endsWith('.png') ? filename : `${filename}.png`);
      URL.revokeObjectURL(pngUrl);
    }, 'image/png');

    URL.revokeObjectURL(url);
  };
  img.src = url;
}

/**
 * Download an existing HTMLCanvasElement as a .png file.
 * Useful for canvas-based components such as VennNetwork.
 */
export function exportCanvasPNG(canvas: HTMLCanvasElement, filename: string) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    triggerDownload(url, filename.endsWith('.png') ? filename : `${filename}.png`);
    URL.revokeObjectURL(url);
  }, 'image/png');
}

/**
 * Render an SVG element to a canvas and download as a .pdf file.
 * @param scale  Resolution multiplier (default 2 for retina-quality).
 */
export async function exportPDF(svgElement: SVGSVGElement, filename: string, scale = 2): Promise<void> {
  const clone = svgElement.cloneNode(true) as SVGSVGElement;

  if (!clone.getAttribute('xmlns')) {
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  }

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(clone);
  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  return new Promise<void>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const vb = svgElement.viewBox.baseVal;
      const width = vb.width || svgElement.getBoundingClientRect().width;
      const height = vb.height || svgElement.getBoundingClientRect().height;

      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;

      const ctx = canvas.getContext('2d')!;
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, width, height);

      const imgData = canvas.toDataURL('image/png');
      const orientation = width >= height ? 'landscape' : 'portrait';
      const pdf = new jsPDF({ orientation, unit: 'px', format: [width, height] });
      pdf.addImage(imgData, 'PNG', 0, 0, width, height);
      pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);

      URL.revokeObjectURL(url);
      resolve();
    };
    img.src = url;
  });
}

/**
 * Download an existing HTMLCanvasElement as a .pdf file.
 * Useful for canvas-based components such as VennNetwork.
 */
export async function exportCanvasPDF(canvas: HTMLCanvasElement, filename: string): Promise<void> {
  const width = canvas.width;
  const height = canvas.height;
  const imgData = canvas.toDataURL('image/png');
  const orientation = width >= height ? 'landscape' : 'portrait';
  const pdf = new jsPDF({ orientation, unit: 'px', format: [width, height] });
  pdf.addImage(imgData, 'PNG', 0, 0, width, height);
  pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}
