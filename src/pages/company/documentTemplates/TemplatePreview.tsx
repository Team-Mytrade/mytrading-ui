// The template's page as it will print, redrawn as the design changes; the dashed frame is where documents go.
import { useEffect, useRef, useState } from "react";
import { drawLetterhead, type LetterheadInputs } from "../../../documents/letterheadCanvas";
import { PAGE_HEIGHT, PAGE_WIDTH } from "../../../documents/templateDesign";

export default function TemplatePreview({ inputs, showGuides }: { inputs: LetterheadInputs; showGuides: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [fontsReady, setFontsReady] = useState(false);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Text drawn before the page's font has loaded comes out in a fallback font
  useEffect(() => {
    let live = true;
    (document.fonts?.ready ?? Promise.resolve()).then(() => live && setFontsReady(true));
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const element = canvas.current;
    if (!element || width <= 0) return;
    const frame = requestAnimationFrame(() => {
      const ratio = Math.min(3, window.devicePixelRatio || 1);
      const height = (width * PAGE_HEIGHT) / PAGE_WIDTH;
      element.width = Math.round(width * ratio);
      element.height = Math.round(height * ratio);
      element.style.width = `${width}px`;
      element.style.height = `${height}px`;
      const ctx = element.getContext("2d");
      if (!ctx) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(element.width / PAGE_WIDTH, element.height / PAGE_HEIGHT);
      drawLetterhead(ctx, inputs, showGuides);
    });
    return () => cancelAnimationFrame(frame);
  }, [inputs, showGuides, width, fontsReady]);

  return (
    <div ref={box} className="w-full">
      <canvas ref={canvas} className="block rounded-sm bg-white shadow-[0_1px_8px_rgba(15,23,42,0.18)] ring-1 ring-slate-200 dark:ring-gray-700" />
    </div>
  );
}
