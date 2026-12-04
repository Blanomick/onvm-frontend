// Fonds, écritures et couleurs des stories
export const BACKGROUNDS = {
  violet: "linear-gradient(160deg, #7C5CFF 0%, #FF6B8A 60%, #FFB86B 100%)",
  nuit: "linear-gradient(160deg, #0A0A0B 0%, #3B2A7A 100%)",
  ocean: "linear-gradient(160deg, #1D5FD6 0%, #9EE6D0 100%)",
  savane: "linear-gradient(160deg, #C25A00 0%, #FFB86B 100%)",
  menthe: "linear-gradient(160deg, #0E8A46 0%, #9EE6D0 100%)",
  rose: "linear-gradient(160deg, #FF3B5C 0%, #FFB8C8 100%)",
};

export const FONTS = {
  classique: { label: "Classique", family: "'Space Grotesk', Inter, sans-serif", weight: 700 },
  elegant: { label: "Élégant", family: "Georgia, 'Times New Roman', serif", weight: 400, italic: true },
  neon: { label: "Néon", family: "Inter, sans-serif", weight: 800, neon: true },
  machine: { label: "Machine", family: "'Courier New', monospace", weight: 700 },
};

export const COLORS = ["#FFFFFF", "#0A0A0B", "#7C5CFF", "#FF3B5C", "#FFB86B", "#12C46B", "#1D5FD6", "#FFFC00"];

export function fontStyle(id, color) {
  const font = FONTS[id] || FONTS.classique;
  return {
    fontFamily: font.family,
    fontWeight: font.weight,
    fontStyle: font.italic ? "italic" : "normal",
    ...(font.neon ? { textShadow: `0 0 0.15em ${color || "#fff"}, 0 0 0.45em ${color || "#7C5CFF"}` } : {}),
  };
}
