import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import type { ReactNode } from 'react';

const DEFAULT_COLORS = [
  '#e63946', '#457b9d', '#2a9d8f', '#e9c46a', '#f4a261', '#9b5de5',
];

export interface CustomizationState {
  fontFamily: string;
  fontSize: number;
  setColors: string[];
  imageWidth: number;
  imageHeight: number;
  aspectLocked: boolean;
}

interface CustomizationContextValue extends CustomizationState {
  setFontFamily: (v: string) => void;
  setFontSize: (v: number) => void;
  setSetColor: (index: number, color: string) => void;
  setImageWidth: (v: number) => void;
  setImageHeight: (v: number) => void;
  setAspectLocked: (v: boolean) => void;
  resetColors: () => void;
}

const DEFAULTS: CustomizationState = {
  fontFamily: 'DM Serif Display',
  fontSize: 12,
  setColors: [...DEFAULT_COLORS],
  imageWidth: 800,
  imageHeight: 600,
  aspectLocked: false,
};

const CustomizationContext = createContext<CustomizationContextValue | null>(null);

export function CustomizationProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<CustomizationState>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('evenn-customization');
      if (saved) {
        try {
          return { ...DEFAULTS, ...JSON.parse(saved) };
        } catch {
          // ignore
        }
      }
    }
    return { ...DEFAULTS };
  });

  useEffect(() => {
    localStorage.setItem('evenn-customization', JSON.stringify(state));
  }, [state]);

  const setFontFamily = useCallback((fontFamily: string) => {
    setState(prev => ({ ...prev, fontFamily }));
  }, []);

  const setFontSize = useCallback((fontSize: number) => {
    setState(prev => ({ ...prev, fontSize }));
  }, []);

  const setSetColor = useCallback((index: number, color: string) => {
    setState(prev => {
      const setColors = [...prev.setColors];
      setColors[index] = color;
      return { ...prev, setColors };
    });
  }, []);

  const setImageWidth = useCallback((imageWidth: number) => {
    setState(prev => {
      if (prev.aspectLocked && prev.imageWidth > 0) {
        const ratio = prev.imageHeight / prev.imageWidth;
        return { ...prev, imageWidth, imageHeight: Math.round(imageWidth * ratio) };
      }
      return { ...prev, imageWidth };
    });
  }, []);

  const setImageHeight = useCallback((imageHeight: number) => {
    setState(prev => {
      if (prev.aspectLocked && prev.imageHeight > 0) {
        const ratio = prev.imageWidth / prev.imageHeight;
        return { ...prev, imageHeight, imageWidth: Math.round(imageHeight * ratio) };
      }
      return { ...prev, imageHeight };
    });
  }, []);

  const setAspectLocked = useCallback((aspectLocked: boolean) => {
    setState(prev => ({ ...prev, aspectLocked }));
  }, []);

  const resetColors = useCallback(() => {
    setState(prev => ({ ...prev, setColors: [...DEFAULT_COLORS] }));
  }, []);

  return (
    <CustomizationContext.Provider
      value={{
        ...state,
        setFontFamily,
        setFontSize,
        setSetColor,
        setImageWidth,
        setImageHeight,
        setAspectLocked,
        resetColors,
      }}
    >
      {children}
    </CustomizationContext.Provider>
  );
}

export function useCustomization(): CustomizationContextValue {
  const ctx = useContext(CustomizationContext);
  if (!ctx) {
    throw new Error('useCustomization must be used within a CustomizationProvider');
  }
  return ctx;
}
