// Loads PeerJS on demand, so practice works even when the library or network is missing.
import { PEERJS_URL, PEERJS_SRI, PEER_SERVER, ICE_SERVERS, CODE_LETTERS, CODE_LENGTH, PROTOCOL } from '../config.js';

let loading = null;
export function loadPeer() {
  if (globalThis.Peer) return Promise.resolve(globalThis.Peer);
  loading ||= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = PEERJS_URL; s.integrity = PEERJS_SRI; s.crossOrigin = 'anonymous';
    s.onload = () => ok(globalThis.Peer);
    s.onerror = () => { loading = null; s.remove(); no(new Error('library')); };
    document.head.append(s);
  });
  return loading;
}
export async function newPeer(id) {
  const Peer = await loadPeer(), opts = { ...PEER_SERVER, debug: 0, config: { iceServers: ICE_SERVERS } };
  return id ? new Peer(id, opts) : new Peer(opts);
}
export function randomCode() {
  const a = new Uint32Array(CODE_LENGTH); crypto.getRandomValues(a);
  return [...a].map((n) => CODE_LETTERS[n % CODE_LETTERS.length]).join('');
}
export const randomToken = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
/** Tidies what a player typed. Returns null when it cannot be a room code. */
export function readCode(text) {
  const c = String(text).toUpperCase().replace(/[^A-Z0-9]/g, '');
  return c.length === CODE_LENGTH && [...c].every((l) => CODE_LETTERS.includes(l)) ? c : null;
}
export function post(conn, msg) {
  if (!conn?.open) return false;
  try { conn.send(JSON.stringify({ v: PROTOCOL, ...msg })); return true; } catch { return false; }
}
