import { useState } from 'react';
import { MessageSquarePlus } from 'lucide-react';
import SuggestCorrectionModal from './SuggestCorrectionModal';
import './SuggestCorrectionModal.css';

interface Props {
  personId: string;
  personName: string;
  compact?: boolean;
}

export default function SuggestCorrectionButton({ personId, personName, compact = false }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className={`btn ${compact ? 'suggest-btn--compact' : ''}`}
        onClick={() => setOpen(true)}
        title="Sugerir una corrección o aportar un dato sobre esta persona"
      >
        <MessageSquarePlus size={15} />
        <span>{compact ? 'Aportar dato' : 'Corregir o aportar dato'}</span>
      </button>

      {open && (
        <SuggestCorrectionModal
          personId={personId}
          personName={personName}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
