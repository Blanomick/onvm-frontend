// Petit message quand on approche de sa limite de mégas du mois
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { setSettings } from "../utils/dataSaver";
import "./Lot1.css";

export default function DataWarnToast() {
  const navigate = useNavigate();
  const [warn, setWarn] = useState(null);
  useEffect(() => {
    const on = (e) => setWarn(e.detail);
    window.addEventListener("onvm:datawarn", on);
    return () => window.removeEventListener("onvm:datawarn", on);
  }, []);
  useEffect(() => {
    if (!warn) return undefined;
    const t = setTimeout(() => setWarn(null), 9000);
    return () => clearTimeout(t);
  }, [warn]);
  if (!warn) return null;
  return (
    <div className="l1-toast" role="status" onClick={() => { setWarn(null); navigate("/petit-forfait"); }}>
      <span>📶 Tu as utilisé {warn.usedMb} Mo sur {warn.limitMb} Mo ce mois-ci.</span>
      <button type="button" onClick={(e) => { e.stopPropagation(); setSettings({ on: true }); setWarn(null); }}>Économiser</button>
    </div>
  );
}
