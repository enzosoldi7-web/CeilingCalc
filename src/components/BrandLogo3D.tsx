import React from 'react';

interface BrandLogo3DProps {
  className?: string;
  size?: 'sm' | 'md';
  continuous?: boolean;
}

export const BrandLogo3D: React.FC<BrandLogo3DProps> = ({
  className = '',
  size = 'md',
  continuous = false,
}) => {
  const isSm = size === 'sm';
  const boxCls = isSm ? 'w-5 h-5' : 'w-7 h-7';
  const iconCls = isSm ? 'w-3.5 h-3.5' : 'w-4.5 h-4.5';
  const depthPx = isSm ? 3 : 4;
  const edgeSizePx = depthPx * 2;
  const radiusCls = isSm ? 'rounded-[4px]' : 'rounded-[5px]';

  return (
    <span
      className={`logo-3d-stage inline-flex items-center justify-center ${boxCls} shrink-0 ${className}`}
      aria-hidden="true"
    >
      <span className={`${continuous ? 'logo-3d-cube-loop' : 'logo-3d-cube'} block ${boxCls}`}>
        {/* Front 60x60 ceiling grid face */}
        <span
          className={`absolute inset-0 ${radiusCls} bg-blue-700 border border-blue-800 flex items-center justify-center shadow-xs`}
          style={{
            transform: `translateZ(${depthPx}px)`,
            backfaceVisibility: 'hidden',
          }}
        >
          <svg
            viewBox="0 0 24 24"
            className={`${iconCls} text-white`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="3.5" y="3.5" width="17" height="17" rx="1.5" />
            <line x1="3.5" y1="12" x2="20.5" y2="12" />
            <line x1="12" y1="3.5" x2="12" y2="20.5" />
            <rect x="5.5" y="5.5" width="4.5" height="4.5" fill="currentColor" fillOpacity="0.28" stroke="none" />
            <rect x="14" y="14" width="4.5" height="4.5" fill="currentColor" fillOpacity="0.28" stroke="none" />
          </svg>
        </span>

        {/* Back face */}
        <span
          className={`absolute inset-0 ${radiusCls} bg-slate-900 border border-slate-700 flex items-center justify-center`}
          style={{
            transform: `rotateY(180deg) translateZ(${depthPx}px)`,
            backfaceVisibility: 'hidden',
          }}
        >
          <svg
            viewBox="0 0 24 24"
            className={`${iconCls} text-sky-300`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="3.5" y="3.5" width="17" height="17" rx="1.5" />
            <line x1="3.5" y1="12" x2="20.5" y2="12" />
            <line x1="12" y1="3.5" x2="12" y2="20.5" />
          </svg>
        </span>

        {/* Right thickness edge */}
        <span
          className="absolute top-[1px] bottom-[1px] right-0 bg-blue-900 border-y border-blue-950"
          style={{
            width: `${edgeSizePx}px`,
            transform: `rotateY(90deg) translateZ(${depthPx}px)`,
          }}
        />

        {/* Left thickness edge */}
        <span
          className="absolute top-[1px] bottom-[1px] left-0 bg-blue-600 border-y border-blue-800"
          style={{
            width: `${edgeSizePx}px`,
            transform: `rotateY(-90deg) translateZ(${depthPx}px)`,
          }}
        />

        {/* Top thickness edge */}
        <span
          className="absolute left-[1px] right-[1px] top-0 bg-sky-400"
          style={{
            height: `${edgeSizePx}px`,
            transform: `rotateX(90deg) translateZ(${depthPx}px)`,
          }}
        />

        {/* Bottom thickness edge */}
        <span
          className="absolute left-[1px] right-[1px] bottom-0 bg-blue-950"
          style={{
            height: `${edgeSizePx}px`,
            transform: `rotateX(-90deg) translateZ(${depthPx}px)`,
          }}
        />
      </span>
    </span>
  );
};
