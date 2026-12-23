import { useBackClose } from "../../utils/backButton";
import React from "react";
import { FiImage, FiCamera, FiFileText, FiBarChart2, FiMapPin, FiMusic } from "react-icons/fi";

const ITEMS = [
  { id: "gallery", label: "Photos et vidéos", icon: FiImage, tone: "violet" },
  { id: "camera", label: "Appareil photo", icon: FiCamera, tone: "ink" },
  { id: "document", label: "Document", icon: FiFileText, tone: "blue" },
  { id: "audio", label: "Audio", icon: FiMusic, tone: "orange" },
  { id: "poll", label: "Sondage", icon: FiBarChart2, tone: "green" },
  { id: "location", label: "Position", icon: FiMapPin, tone: "red" },
];

export default function AttachSheet({ onPick, onClose }) {
  useBackClose(() => onClose?.());
  return (
    <div className="onvm-sheet__backdrop" onClick={onClose} role="presentation">
      <div className="onvm-sheet onvm-attach" role="dialog" aria-label="Joindre" onClick={(e) => e.stopPropagation()}>
        <span className="onvm-sheet__grip" aria-hidden="true" />
        <div className="onvm-attach__grid">
          {ITEMS.map(({ id, label, icon: Icon, tone }) => (
            <button key={id} type="button" className={`onvm-attach__item is-${tone}`} onClick={() => onPick(id)}>
              <span>
                <Icon />
              </span>
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
