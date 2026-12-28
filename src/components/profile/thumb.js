import { fastImage, videoPoster } from "../../utils/fastMedia";
import { mediaUrl } from "../discover/PostCard";

// Première image ou vidéo d'une publication, pour les grilles
export function postThumb(post) {
  const m = (Array.isArray(post?.media) ? post.media : []).find((x) => x && (x.url || x.blurUrl) && !/audio/i.test(x.kind || ""));
  if (!m) return null;
  const url = mediaUrl(m.url || m.blurUrl);
  const isVideo = /video/i.test(m.kind || "") || /\.(mp4|mov|webm|m4v)(\?|$)/i.test(url);
  if (!m.url) return { image: url, isVideo, locked: true };
  return { image: isVideo ? videoPoster(url, 480) : fastImage(url, 480), isVideo, url };
}
