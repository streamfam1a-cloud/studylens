"use client";

import { useId } from "react";
import type { DiagramPoint } from "@/lib/study-types";

interface DiagramPreviewProps {
  points: DiagramPoint[];
}

export function DiagramPreview({ points }: DiagramPreviewProps) {
  const gradientId = useId().replace(/:/g, "study-gradient");
  if (points.length < 2) return null;

  const width = 360;
  const height = 240;
  const padding = 38;
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const minX = Math.min(...xs, 0);
  const maxX = Math.max(...xs, 0);
  const minY = Math.min(...ys, 0);
  const maxY = Math.max(...ys, 0);
  const spanX = Math.max(1, maxX - minX);
  const spanY = Math.max(1, maxY - minY);
  const padX = spanX * 0.14;
  const padY = spanY * 0.14;
  const domainMinX = minX - padX;
  const domainMaxX = maxX + padX;
  const domainMinY = minY - padY;
  const domainMaxY = maxY + padY;

  const mapX = (x: number) => padding + ((x - domainMinX) / (domainMaxX - domainMinX)) * (width - padding * 2);
  const mapY = (y: number) => height - padding - ((y - domainMinY) / (domainMaxY - domainMinY)) * (height - padding * 2);
  const path = points.map((point, index) => `${index === 0 ? "M" : "L"} ${mapX(point.x).toFixed(1)} ${mapY(point.y).toFixed(1)}`).join(" ");
  const zeroX = mapX(0);
  const zeroY = mapY(0);
  const showYAxis = zeroX >= padding && zeroX <= width - padding;
  const showXAxis = zeroY >= padding && zeroY <= height - padding;

  return (
    <div className="overflow-hidden rounded-2xl border border-cyan-100 bg-white">
      <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full" role="img" aria-label="Connected coordinate points">
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#0891b2" />
            <stop offset="100%" stopColor="#7c3aed" />
          </linearGradient>
        </defs>
        <rect width={width} height={height} fill="#f8fafc" />
        {[0, 1, 2, 3, 4].map((line) => {
          const x = padding + (line / 4) * (width - padding * 2);
          const y = padding + (line / 4) * (height - padding * 2);
          return (
            <g key={line} stroke="#e2e8f0" strokeWidth="1">
              <line x1={x} y1={padding} x2={x} y2={height - padding} />
              <line x1={padding} y1={y} x2={width - padding} y2={y} />
            </g>
          );
        })}
        {showYAxis && <line x1={zeroX} y1={padding} x2={zeroX} y2={height - padding} stroke="#94a3b8" strokeWidth="1.5" />}
        {showXAxis && <line x1={padding} y1={zeroY} x2={width - padding} y2={zeroY} stroke="#94a3b8" strokeWidth="1.5" />}
        <path d={path} fill="none" stroke={`url(#${gradientId})`} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        {points.map((point, index) => {
          const cx = mapX(point.x);
          const cy = mapY(point.y);
          return (
            <g key={`${point.label}-${index}`}>
              <circle cx={cx} cy={cy} r="10" fill="white" stroke="#0891b2" strokeWidth="3" />
              <circle cx={cx} cy={cy} r="3.5" fill="#7c3aed" />
              <text x={cx + 12} y={cy - 10} fontSize="13" fontWeight="800" fill="#0f172a">
                {point.label ?? `P${index + 1}`}
              </text>
              <text x={cx + 12} y={cy + 7} fontSize="10.5" fill="#475569">
                ({point.x}, {point.y})
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
