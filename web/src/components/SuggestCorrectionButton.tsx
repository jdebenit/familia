import { useState } from 'react';
import { MessageSquarePlus, X, Mail, Copy, Check, MessageCircle, ExternalLink } from 'lucide-react';

interface Props {
  personId: string;
  personName: string;
  compact?: boolean;
}

const TARGET_EMAIL = ['jf.benito', 'gmail.com'].join('@');

export default function SuggestCorrectionButton({ personId, personName, compact = false }: Props) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState('Corregir un dato existente');
  const [senderName, setSenderName] = useState('');
  const [details, setDetails] = useState('');
  const [sourceNote, setSourceNote] = useState('');
  const [copied, setCopied] = useState(false);
  const [validationMsg, setValidationMsg] = useState('');

  const buildSubject = () => `[Genealogía] ${kind}: ${personName}`;

  const buildPlainBody = () => {
    const pageUrl = typeof window !== 'undefined' ? window.location.href : '';
    return [
      `Persona: ${personName} (${personId})`,
      `Tipo: ${kind}`,
      `Enviado por: ${senderName.trim() || 'Familiar'}`,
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
    const subject = encodeURIComponent(buildSubject());
    const body = encodeURIComponent(buildPlainBody());
    window.location.href = `mailto:${TARGET_EMAIL}?subject=${subject}&body=${body}`;
  };

  const openGmailWeb = () => {
    if (!ensureDetails()) return;
    const subject = encodeURIComponent(buildSubject());
    const body = encodeURIComponent(buildPlainBody());
    window.open(
      `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(TARGET_EMAIL)}&su=${subject}&body=${body}`,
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

  const closeModal = () => {
    setOpen(false);
    setValidationMsg('');
  };

  return (
    <>
      <button
        type="button"
        className="btn"
        onClick={() => {
          setValidationMsg('');
          setOpen(true);
        }}
        title="Sugerir una corrección o aportar un dato sobre esta persona"
        style={compact ? { fontSize: '0.8rem', padding: '0.42rem 0.6rem' } : undefined}
      >
        <MessageSquarePlus size={15} />
        <span>{compact ? 'Aportar dato' : 'Corregir o aportar dato'}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="suggest-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            background: 'rgba(15, 20, 28, 0.55)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <div
            className="card"
            style={{
              width: '100%',
              maxWidth: '500px',
              padding: '1.35rem 1.45rem',
              boxShadow: 'var(--shadow-lg)',
              maxHeight: '92vh',
              overflowY: 'auto',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '0.75rem',
                marginBottom: '0.9rem',
                paddingBottom: '0.65rem',
                borderBottom: '1px solid var(--border-subtle)',
              }}
            >
              <div>
                <h2 id="suggest-modal-title" style={{ margin: 0, fontSize: '1.15rem' }}>
                  Corregir o aportar dato
                </h2>
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
                  Ficha: <strong>{personName}</strong>
                </p>
              </div>
              <button
                type="button"
                className="btn btn--icon"
                aria-label="Cerrar"
                onClick={closeModal}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.83rem' }}>
                <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>Tipo de aportación</span>
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value)}
                  style={{
                    padding: '0.5rem 0.65rem',
                    borderRadius: '6px',
                    border: '1px solid var(--border-strong)',
                    background: 'var(--bg-page)',
                    color: 'var(--text-primary)',
                    fontSize: '0.88rem',
                  }}
                >
                  <option value="Corregir un dato existente">Corregir un dato existente</option>
                  <option value="Aportar fecha o lugar">Aportar fecha o lugar</option>
                  <option value="Añadir familiar o relación">Añadir familiar o relación</option>
                  <option value="Aportar foto o documento">Avisar de foto o documento disponible</option>
                  <option value="Anécdota o historia familiar">Anécdota o historia familiar</option>
                </select>
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.83rem' }}>
                <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                  Tu nombre o parentesco (opcional)
                </span>
                <input
                  type="text"
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="Ej.: Ana María, Tío Isidro, Inés…"
                  style={{
                    padding: '0.5rem 0.65rem',
                    borderRadius: '6px',
                    border: '1px solid var(--border-strong)',
                    background: 'var(--bg-page)',
                    color: 'var(--text-primary)',
                    fontSize: '0.88rem',
                  }}
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.83rem' }}>
                <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                  Dato nuevo o corrección *
                </span>
                <textarea
                  rows={4}
                  value={details}
                  onChange={(e) => {
                    setDetails(e.target.value);
                    if (validationMsg) setValidationMsg('');
                  }}
                  placeholder="Escribe aquí la fecha, nombre completo, profesión, domicilio o corrección…"
                  style={{
                    padding: '0.55rem 0.65rem',
                    borderRadius: '6px',
                    border: '1px solid var(--border-strong)',
                    background: 'var(--bg-page)',
                    color: 'var(--text-primary)',
                    fontSize: '0.88rem',
                    fontFamily: 'inherit',
                    resize: 'vertical',
                  }}
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.83rem' }}>
                <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                  Fuente o cómo se sabe (opcional)
                </span>
                <input
                  type="text"
                  value={sourceNote}
                  onChange={(e) => setSourceNote(e.target.value)}
                  placeholder="Ej.: Libro de familia, recuerdo familiar, foto antigua…"
                  style={{
                    padding: '0.5rem 0.65rem',
                    borderRadius: '6px',
                    border: '1px solid var(--border-strong)',
                    background: 'var(--bg-page)',
                    color: 'var(--text-primary)',
                    fontSize: '0.88rem',
                  }}
                />
              </label>

              {validationMsg && (
                <p
                  role="alert"
                  style={{
                    margin: 0,
                    padding: '0.5rem 0.7rem',
                    borderRadius: '6px',
                    background: 'var(--rel-low-bg)',
                    color: 'var(--rel-low)',
                    fontSize: '0.82rem',
                  }}
                >
                  {validationMsg}
                </p>
              )}

              <p style={{ margin: '0.1rem 0 0', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Elige cómo enviárselo a Jorge (el mensaje ya va redactado automáticamente):
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                <button type="button" className="btn btn--primary" onClick={openMailto}>
                  <Mail size={15} />
                  <span>Enviar por correo</span>
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={openWhatsApp}
                  style={{
                    background: '#1f7a53',
                    borderColor: '#1f7a53',
                    color: '#ffffff',
                  }}
                >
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
      )}
    </>
  );
}
