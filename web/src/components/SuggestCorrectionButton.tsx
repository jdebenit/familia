import { useState, type FormEvent } from 'react';
import { MessageSquarePlus, X, Send, Mail, CheckCircle2 } from 'lucide-react';

interface Props {
  personId: string;
  personName: string;
  compact?: boolean;
}

const TARGET_EMAIL = ['jf.benito', 'gmail.com'].join('@');

export default function SuggestCorrectionButton({ personId, personName, compact = false }: Props) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState('Corregir un dato');
  const [senderName, setSenderName] = useState('');
  const [details, setDetails] = useState('');
  const [sourceNote, setSourceNote] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  const buildSubject = () => `[Genealogía] ${kind}: ${personName}`;

  const buildPlainBody = () => {
    const pageUrl = typeof window !== 'undefined' ? window.location.href : '';
    return [
      `Persona: ${personName} (${personId})`,
      `Tipo: ${kind}`,
      `Enviado por: ${senderName.trim() || 'Familiar (sin especificar)'}`,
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

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!details.trim()) return;
    setStatus('sending');
    setErrorMsg('');

    try {
      const res = await fetch(`https://formsubmit.co/ajax/${TARGET_EMAIL}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          _subject: buildSubject(),
          _template: 'table',
          persona: `${personName} (${personId})`,
          tipo: kind,
          enviado_por: senderName.trim() || 'Familiar (sin especificar)',
          detalle: details.trim(),
          fuente: sourceNote.trim() || 'No especificada',
          url: typeof window !== 'undefined' ? window.location.href : '',
        }),
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      setStatus('sent');
    } catch {
      setStatus('error');
      setErrorMsg(
        'No se pudo enviar automáticamente desde el navegador. Puedes pulsar «Abrir en mi correo» para enviarlo directamente.'
      );
    }
  };

  const openMailto = () => {
    const subject = encodeURIComponent(buildSubject());
    const body = encodeURIComponent(buildPlainBody());
    window.location.href = `mailto:${TARGET_EMAIL}?subject=${subject}&body=${body}`;
  };

  const resetAndClose = () => {
    setOpen(false);
    if (status === 'sent') {
      setDetails('');
      setSourceNote('');
      setStatus('idle');
    }
  };

  return (
    <>
      <button
        type="button"
        className="btn"
        onClick={() => {
          setStatus('idle');
          setErrorMsg('');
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
            if (e.target === e.currentTarget) resetAndClose();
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
              maxWidth: '480px',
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
                onClick={resetAndClose}
              >
                <X size={16} />
              </button>
            </div>

            {status === 'sent' ? (
              <div style={{ textAlign: 'center', padding: '1rem 0.5rem' }}>
                <CheckCircle2
                  size={40}
                  style={{ color: 'var(--rel-high)', marginBottom: '0.6rem' }}
                />
                <h3 style={{ margin: '0 0 0.4rem', fontSize: '1.08rem' }}>¡Aportación enviada!</h3>
                <p style={{ margin: '0 0 1.1rem', fontSize: '0.87rem', color: 'var(--text-secondary)' }}>
                  Se ha enviado tu mensaje a Jorge para revisarlo e incorporarlo al árbol familiar.
                </p>
                <button type="button" className="btn btn--primary" onClick={resetAndClose}>
                  Cerrar
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}
              >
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
                    <option value="Corregir un dato">Corregir un dato existente</option>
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
                    placeholder="Ej.: Tío Isidro, Inés, Ana María…"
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
                    required
                    rows={4}
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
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

                {errorMsg && (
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
                    {errorMsg}
                  </p>
                )}

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.25rem' }}>
                  <button
                    type="submit"
                    className="btn btn--primary"
                    disabled={status === 'sending'}
                    style={{ flex: 1 }}
                  >
                    <Send size={15} />
                    <span>{status === 'sending' ? 'Enviando…' : 'Enviar aportación'}</span>
                  </button>
                  <button
                    type="button"
                    className="btn"
                    onClick={openMailto}
                    title="Abrir tu aplicación de correo con el mensaje ya rellenado"
                  >
                    <Mail size={15} />
                    <span>Abrir en mi correo</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
