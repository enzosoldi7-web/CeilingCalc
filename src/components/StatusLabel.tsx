import React from 'react';
import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { CheckStatus } from '../types/ceiling';

interface StatusLabelProps {
  status: CheckStatus;
  compact?: boolean;
}

export const StatusLabel: React.FC<StatusLabelProps> = ({ status, compact = false }) => {
  if (status === 'ok') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{compact ? 'OK' : 'Verificato'}</span>
      </span>
    );
  }
  if (status === 'warning') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap shrink-0">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{compact ? 'Attenzione' : 'Margine ridotto'}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap shrink-0">
      <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>{compact ? 'Non verif.' : 'Non verificato'}</span>
    </span>
  );
};
