import React from 'react';

interface BrandLogo3DProps {
  className?: string;
}

export const BrandLogo3D: React.FC<BrandLogo3DProps> = ({ className = '' }) => {
  const halfDepth = '4px';

  return (
    <span
      className={`logo-3d-stage inline-flex items-center justify-center w-7 h-7 shrink-0 ${className}`}
      aria-hidden="true"
    >
      <span className="logo-3d-cube block w-7 h-7">
        {/* Front 60x60 ceiling grid face */}
        <span
          className="absolute inset-0 rounded-[5px] bg-blue-700 border border-blue-800 flex items-center justify-center shadow-xs"
          style={{
            transform: `translateZ(${halfDepth})`,
            backfaceVisibility: 'hidden',
          }}
        >
          <svg
            viewBox="0 0 24 24"
            className="w-4.5 h-4.5 text-white"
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
          className="absolute inset-0 rounded-[5px] bg-slate-900 border border-slate-700 flex items-center justify-center"
          style={{
            transform: `rotateY(180deg) translateZ(${halfDepth})`,
            backfaceVisibility: 'hidden',
          }}
        >
          <svg
            viewBox="0 0 24 24"
            className="w-4.5 h-4.5 text-sky-300"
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
          className="absolute top-[1px] bottom-[1px] right-0 w-[8px] bg-blue-900 border-y border-blue-950"
          style={{
            transform: 'rotateY(90deg) translateZ(4px)',
          }}
        />

        {/* Left thickness edge */}
        <span
          className="absolute top-[1px] bottom-[1px] left-0 w-[8px] bg-blue-600 border-y border-blue-800"
          style={{
            transform: 'rotateY(-90deg) translateZ(4px)',
          }}
        />

        {/* Top thickness edge */}
        <span
          className="absolute left-[1px] right-[1px] top-0 h-[8px] bg-sky-400"
          style={{
            transform: 'rotateX(90deg) translateZ(4px)',
          }}
        />

        {/* Bottom thickness edge */}
        <span
          className="absolute left-[1px] right-[1px] bottom-0 h-[8px] bg-blue-950"
          style={{
            transform: 'rotateX(-90deg) translateZ(4px)',
          }}
        />
      </span>
    </span>
  );
};
