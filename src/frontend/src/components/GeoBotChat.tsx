import { useEffect, useRef, useState } from "react";
import { sendGeobotChat, type GeobotEvalResult } from "../api/geobot";

interface ChatMsg {
  id: string;
  role: "user" | "assistant";
  text: string;
}

const STARTER_PROMPTS = [
  "¿Por qué este punto tiene este porcentaje?",
  "Explícame el índice de Gini en palabras simples",
  "¿Qué significa la campana de variabilidad?",
  "¿Cómo descargo las capas para QGIS en EPSG:32718?",
];

export function GeoBotChat({
  chatEnabled,
  evalResult,
  selectedLabel,
}: {
  chatEnabled: boolean;
  evalResult: GeobotEvalResult | null;
  selectedLabel: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [interactionId, setInteractionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: "welcome",
      role: "assistant",
      text:
        "Hola, soy GeoBot IA (gemini-3.8-flash). Puedo explicarte el resultado del punto o área que selecciones en el mapa, las 16 variables (OPT16), el índice de Gini, la campana de variabilidad o cómo descargar las capas SIG en EPSG:32718.",
    },
  ]);

  const bodyRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    }
  }, [messages, open, busy]);

  const sendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || busy) return;
    setInput("");
    const userMsg: ChatMsg = { id: `u-${Date.now()}`, role: "user", text };
    setMessages((prev) => [...prev, userMsg]);
    setBusy(true);

    try {
      const ctx = evalResult?.has_data
        ? { ...evalResult, selected_label: selectedLabel }
        : null;
      const res = await sendGeobotChat({
        message: text,
        previous_interaction_id: interactionId,
        eval_context: ctx,
      });
      if (res.interaction_id) setInteractionId(res.interaction_id);
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: "assistant", text: res.reply },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          text: `No se pudo responder ahora: ${err instanceof Error ? err.message : String(err)}`,
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const contextTag = evalResult?.has_data
    ? `${selectedLabel || evalResult.province} · ${evalResult.susceptibility_pct}%`
    : "Contexto general de Áncash";

  return (
    <div className="gb-chat-anchor">
      {open && (
        <div className="gb-chat-panel" role="dialog" aria-label="Chatbot GeoBot IA">
          <div className="gb-chat-head">
            <div>
              <div className="gb-chat-title">✦ GeoBot IA · Asistente en vivo</div>
              <div className="gb-chat-sub">{contextTag}</div>
            </div>
            <div style={{ display: "flex", gap: 5 }}>
              <button
                type="button"
                className="gb-btn"
                style={{ padding: "4px 7px", fontSize: 10 }}
                onClick={() => {
                  setInteractionId(null);
                  setMessages((m) => m.slice(0, 1));
                }}
                title="Nueva conversación"
              >
                Limpiar
              </button>
              <button
                type="button"
                className="gb-btn"
                style={{ padding: "4px 8px", fontSize: 11 }}
                onClick={() => setOpen(false)}
                aria-label="Cerrar asistente"
              >
                ✕
              </button>
            </div>
          </div>

          <div className="gb-chat-body" ref={bodyRef}>
            {!chatEnabled && (
              <div className="gb-dl-note" style={{ marginTop: 0, borderColor: "var(--warn)" }}>
                Configura <code>GEMINI_API_KEY</code> en las variables de entorno de Railway para activar el asistente.
              </div>
            )}

            {messages.map((m) => (
              <div key={m.id} className={`gb-chat-msg gb-chat-msg--${m.role}`}>
                {m.text}
              </div>
            ))}

            {busy && <div className="gb-chat-msg gb-chat-msg--assistant">Analizando con GeoBot IA…</div>}

            {messages.length <= 2 && !busy && (
              <div className="gb-chat-starters">
                {STARTER_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    className="gb-chat-starter"
                    onClick={() => sendMessage(q)}
                    disabled={!chatEnabled}
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
          </div>

          <form
            className="gb-chat-form"
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
          >
            <input
              type="text"
              className="gb-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={chatEnabled ? "Pregunta sobre el punto, Gini o capas..." : "Falta GEMINI_API_KEY"}
              disabled={!chatEnabled || busy}
              aria-label="Mensaje para GeoBot IA"
            />
            <button type="submit" className="gb-btn gb-btn--primary" disabled={!chatEnabled || busy || !input.trim()}>
              Enviar
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        className="gb-chat-fab"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title="Consultar dudas en tiempo real con GeoBot IA (gemini-3.8-flash)"
      >
        <span>✦</span>
        <span>{open ? "Cerrar GeoBot IA" : "GeoBot IA"}</span>
      </button>
    </div>
  );
}
