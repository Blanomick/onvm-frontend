import { useCallback, useRef, useState } from "react";

// Animation de sortie d'une carte supprimée (elle rétrécit puis se replie)
export default function useLeaving() {
  const ref = useRef(null);
  const [leaving, setLeaving] = useState(false);
  const onLeaving = useCallback((value) => {
    const el = ref.current;
    if (el) {
      if (value) {
        el.style.maxHeight = `${el.offsetHeight}px`;
        void el.offsetHeight; // force le navigateur à prendre la hauteur de départ
      } else {
        el.style.maxHeight = "";
      }
    }
    setLeaving(value);
  }, []);
  return { ref, leaving, onLeaving, className: leaving ? "onvm-post-leaving" : "" };
}
