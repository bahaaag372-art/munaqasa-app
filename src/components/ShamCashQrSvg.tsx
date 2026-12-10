import React from 'react';

interface ShamCashQrSvgProps {
  walletId: string;
  customQrDataUrl?: string;
  size?: number;
}

export const ShamCashQrSvg: React.FC<ShamCashQrSvgProps> = ({
  walletId,
  customQrDataUrl,
  size = 176,
}) => {
  if (customQrDataUrl) {
    return (
      <div className="inline-flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-3">
        <img
          src={customQrDataUrl}
          alt={`رمز QR شام كاش للحساب ${walletId}`}
          referrerPolicy="no-referrer"
          style={{ width: size, height: size }}
          className="object-contain rounded-lg"
        />
      </div>
    );
  }

  // Deterministic 21x21 QR-style matrix generated from walletId
  const gridSize = 21;
  let hash = 2166136261;
  for (let i = 0; i < walletId.length; i++) {
    hash ^= walletId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const isFinder = (r: number, c: number) => {
    const inTopLeft = r < 7 && c < 7;
    const inTopRight = r < 7 && c >= gridSize - 7;
    const inBottomLeft = r >= gridSize - 7 && c < 7;
    return inTopLeft || inTopRight || inBottomLeft;
  };

  const finderCell = (r: number, c: number) => {
    const lr = r >= gridSize - 7 ? r - (gridSize - 7) : r;
    const lc = c >= gridSize - 7 ? c - (gridSize - 7) : c;
    if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
    if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
    return false;
  };

  const rects: React.ReactNode[] = [];
  for (let r = 0; r < gridSize; r++) {
    for (let c = 0; c < gridSize; c++) {
      let filled = false;
      if (isFinder(r, c)) {
        filled = finderCell(r, c);
      } else if (r === 6 || c === 6) {
        filled = (r + c) % 2 === 0;
      } else {
        const bitSeed = (hash ^ (r * 31 + c * 17)) >>> 0;
        filled = bitSeed % 3 !== 0;
      }
      if (filled) {
        rects.push(
          <rect
            key={`${r}-${c}`}
            x={c + 1}
            y={r + 1}
            width={1}
            height={1}
            fill="#0F172A"
            rx={0.12}
          />
        );
      }
    }
  }

  return (
    <div className="inline-flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-3">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${gridSize + 2} ${gridSize + 2}`}
        role="img"
        aria-label={`رمز QR شام كاش للحساب ${walletId}`}
      >
        <rect x="0" y="0" width={gridSize + 2} height={gridSize + 2} fill="#FFFFFF" />
        {rects}
      </svg>
    </div>
  );
};
