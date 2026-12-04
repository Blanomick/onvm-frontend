const API = (process.env.REACT_APP_API_URL || "").replace(/\/+$/, "");

export async function reactToMoment(postId, kind) {
  const token = localStorage.getItem("token");
  const response = await fetch(`${API}/api/moments/posts/${postId}/react`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ kind }),
  });
  if (!response.ok) throw new Error("Réaction impossible.");
  return response.json().catch(() => ({}));
}
