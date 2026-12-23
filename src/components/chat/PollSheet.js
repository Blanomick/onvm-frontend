import { useBackClose } from "../../utils/backButton";
import React, { useState } from "react";
import { FiPlus, FiX } from "react-icons/fi";

export default function PollSheet({ onSend, onClose }) {
  useBackClose(() => onClose?.());
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [multiple, setMultiple] = useState(false);
  const [busy, setBusy] = useState(false);

  const filled = options.map((o) => o.trim()).filter(Boolean);
  const ready = question.trim() && filled.length >= 2 && !busy;

  const submit = async () => {
    if (!ready) return;
    setBusy(true);
    const ok = await onSend({ question: question.trim(), options: filled, multiple });
    setBusy(false);
    if (ok) onClose();
  };

  return (
    <div className="onvm-sheet__backdrop" onClick={onClose} role="presentation">
      <div className="onvm-sheet onvm-poll-form" role="dialog" aria-label="Créer un sondage" onClick={(e) => e.stopPropagation()}>
        <span className="onvm-sheet__grip" aria-hidden="true" />
        <h3>Nouveau sondage</h3>
        <label className="onvm-field">
          <span>Question</span>
          <input
            autoFocus
            value={question}
            maxLength={200}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="On se retrouve où samedi ?"
          />
        </label>
        <span className="onvm-field__label">Choix</span>
        {options.map((value, index) => (
          <div key={index} className="onvm-poll-form__option">
            <input
              value={value}
              maxLength={80}
              onChange={(e) => setOptions((list) => list.map((o, i) => (i === index ? e.target.value : o)))}
              placeholder={`Choix ${index + 1}`}
            />
            {options.length > 2 && (
              <button type="button" aria-label="Retirer ce choix" onClick={() => setOptions((list) => list.filter((_, i) => i !== index))}>
                <FiX />
              </button>
            )}
          </div>
        ))}
        {options.length < 10 && (
          <button type="button" className="onvm-poll-form__add" onClick={() => setOptions((list) => [...list, ""])}>
            <FiPlus /> Ajouter un choix
          </button>
        )}
        <label className="onvm-switch">
          <input type="checkbox" checked={multiple} onChange={(e) => setMultiple(e.target.checked)} />
          <span className="onvm-switch__track" aria-hidden="true" />
          Autoriser plusieurs réponses
        </label>
        <button type="button" className="onvm-btn-primary" disabled={!ready} onClick={submit}>
          {busy ? "Envoi…" : "Envoyer le sondage"}
        </button>
      </div>
    </div>
  );
}
