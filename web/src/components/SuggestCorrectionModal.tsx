import { useEffect, useState } from 'react';
import { X, Mail, Copy, Check, MessageCircle, ExternalLink } from 'lucide-react';
import { getActiveFamilyMember } from '../lib/accessConfig';
import './SuggestCorrectionModal.css';

interface Props {
  personId: string;
  personName: string;
  onClose: () => void;
}

const TARGET_EMAIL = ['jf.benito', 'gmail.com'].join('@');

export default function SuggestCorrectionModal({ personId, personName, onClose }: Props) {
  const [kind, setKind] = useState('Corregir un dato existente');
  const [senderName, setSenderName] = useState('');
  const [senderId, setSenderId] = useState('');
  const [details, setDetails] = useState('');
  const [sourceNote, setSourceNote] = useState('');
  const [copied, setCopied] = useState(false);
  const [validationMsg, setValidationMsg] = useState('');

  useEffect(() => {
    const active = getActiveFamilyMember();
    if (active) {
      setSenderName((prev) => prev || active.name);
      setSenderId(active.id);
    }
  }, []);

  const buildSubject = () => `[Genealogía] ${kind}: ${personName}`;

  const buildPlainBody = () => {
    const pageUrl = typeof window !== 'undefined' ? window.location.href : '';
    const senderLabel = senderName.trim()
      ? senderId
        ? `${senderName.trim()} (${senderId})`
        : senderName.trim()
      : 'Familiar';
    return [
      `Persona: ${personName} (${personId})`,
      `Tipo: ${kind}`,
      `Enviado por: ${senderLabel}`,
      '',
      'Detalle / corrección:',
      details.trim(),
      '',
      sourceNote.trim() ? `Fuente / cómo se sabe: ${sourceNote.trim()}` : '',
      pageUrl ? `Enlace ficha: ${pageUrl}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  };

  const ensureDetails = () => {
    if (!details.trim()) {
      setValidationMsg('Escribe primero el dato nuevo o la corrección.');
      return false;
    }
    setValidationMsg('');
    return true;
  };

  const openMailto = () => {
    if (!ensureDetails()) return;
    window.location.href = `mailto:${TARGET_EMAIL}?subject=${encodeURIComponent(
      buildSubject()
    )}&body=${encodeURIComponent(buildPlainBody())}`;
  };

  const openGmailWeb = () => {
    if (!ensureDetails()) return;
    window.open(
      `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
        TARGET_EMAIL
      )}&su=${encodeURIComponent(buildSubject())}&body=${encodeURIComponent(buildPlainBody())}`,
      '_blank',
      'noopener,noreferrer'
    );
  };

  const openWhatsApp = () => {
    if (!ensureDetails()) return;
    const text = encodeURIComponent(`${buildSubject()}\n\n${buildPlainBody()}`);
    window.open(`https://wa.me/?text=${text}`, '_blank', 'noopener,noreferrer');
  };

  const copyText = async () => {
    if (!ensureDetails()) return;
    try {
      await navigator.clipboard.writeText(`${buildSubject()}\n\n${buildPlainBody()}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setValidationMsg('No se pudo copiar automáticamente; selecciona y copia el texto manualmente.');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="suggest-modal-title"
      className="suggest-modal__backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="card suggest-modal__card">
        <div className="suggest-modal__header">
          <div>
            <h2 id="suggest-modal-title" className="suggest-modal__title">
              Corregir o aportar dato
            </h2>
            <p className="suggest-modal__subtitle">
              Ficha: <strong>{personName}</strong>
            </p>
          </div>
          <button type="button" className="btn btn--icon" aria-label="Cerrar" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="suggest-modal__form">
          <label className="suggest-modal__field">
            <span className="suggest-modal__label">Tipo de aportación</span>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              className="suggest-modal__input"
            >
              <option value="Corregir un dato existente">Corregir un dato existente</option>
              <option value="Aportar fecha o lugar">Aportar fecha o lugar</option>
              <option value="Añadir familiar o relación">Añadir familiar o relación</option>
              <option value="Aportar foto o documento">Avisar de foto o documento disponible</option>
              <option value="Anécdota o historia familiar">Anécdota o historia familiar</option>
            </select>
          </label>

          <label className="suggest-modal__field">
            <span className="suggest-modal__label">Tu nombre o parentesco (opcional)</span>
            <input
              type="text"
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder="Ej.: Ana María, Tío Isidro, Inés…"
              className="suggest-modal__input"
            />
          </label>

          <label className="suggest-modal__field">
            <span className="suggest-modal__label">Dato nuevo o corrección *</span>
            <textarea
              rows={4}
              value={details}
              onChange={(e) => {
                setDetails(e.target.value);
                if (validationMsg) setValidationMsg('');
              }}
              placeholder="Escribe aquí la fecha, nombre completo, profesión, domicilio o corrección…"
              className="suggest-modal__input suggest-modal__textarea"
            />
          </label>

          <label className="suggest-modal__field">
            <span className="suggest-modal__label">Fuente o cómo se sabe (opcional)</span>
            <input
              type="text"
              value={sourceNote}
              onChange={(e) => setSourceNote(e.target.value)}
              placeholder="Ej.: Libro de familia, recuerdo familiar, foto antigua…"
              className="suggest-modal__input"
            />
          </label>

          {validationMsg && (
            <p role="alert" className="suggest-modal__error">
              {validationMsg}
            </p>
          )}

          <p className="suggest-modal__hint">
            Elige cómo enviárselo a Jorge (el mensaje ya va redactado automáticamente):
          </p>

          <div className="suggest-modal__channels">
            <button type="button" className="btn btn--primary" onClick={openMailto}>
              <Mail size={15} />
              <span>Enviar por correo</span>
            </button>
            <button type="button" className="btn suggest-modal__whatsapp" onClick={openWhatsApp}>
              <MessageCircle size={15} />
              <span>Enviar por WhatsApp</span>
            </button>
            <button type="button" className="btn" onClick={openGmailWeb}>
              <ExternalLink size={14} />
              <span>Abrir en Gmail web</span>
            </button>
            <button type="button" className="btn" onClick={copyText}>
              {copied ? <Check size={15} /> : <Copy size={15} />}
              <span>{copied ? '¡Mensaje copiado!' : 'Copiar texto'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
