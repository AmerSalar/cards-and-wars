// Versions, connection settings and constants. This is the only file you need to
// edit to add a TURN server.
export const GAME_VERSION = '1.0.0';
export const PROTOCOL = 1; // both players must have the same number

export const PEERJS_URL = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js';
export const PEERJS_SRI = 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu';

// ---------------------------------------------------------------------------
// ICE SERVERS: how the two browsers find each other.
//
// STUN servers are free and are enough for most home networks. Some mobile and
// university networks block direct connections; those need a TURN server, which
// relays the traffic. To add one, copy the example, fill in the details from your
// TURN provider and remove the // marks:
//
//   { urls: 'turn:turn.example.com:3478', username: 'your-username', credential: 'your-password' },
//
// Anyone can read this file on your website, so use limited or short-lived
// credentials rather than a password you care about.
// ---------------------------------------------------------------------------
export const ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

// The free PeerJS cloud broker introduces the two players. To use your own
// broker, set for example { host: 'peer.example.com', port: 443, path: '/', secure: true }.
export const PEER_SERVER = {};

export const PEER_PREFIX = 'cards-and-wars-picnic-v1-';
export const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I
export const CODE_LENGTH = 6;

export const NET = {
  heartbeatMs: 2500,   // how often each side says "still here"
  silentMs: 9000,      // no message for this long means the line has dropped
  rejoinMs: 60000,     // how long the host keeps a match open for a lost guest
  joinTimeoutMs: 20000,
  maxGuestMessage: 6000,   // characters; anything longer is thrown away
  maxHostMessage: 200000,
  maxPerSecond: 25,    // messages a guest may send each second
};
