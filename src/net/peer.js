// Peer to peer: the two players of a match also send each other their controls directly, over a
// WebRTC data channel, so the other plane's controls arrive after the trip between them instead
// of the trip through the server. The server still runs the match and has the last word: what
// comes this way is only an early copy. The handshake goes through the server (`rtc` messages).

/** ICE servers from the server's list: "stun:host:port", or "turn:host:port user password". */
export function iceServers(list) {
  return (Array.isArray(list) ? list : []).map((s) => {
    const [urls, username, credential] = String(s).trim().split(/\s+/);
    return username ? { urls, username, credential } : { urls };
  }).filter((s) => /^(stun|turns?):/.test(s.urls));
}

/**
 * The link to the other player. `send(d)` passes handshake messages to the server, `onInput(k, i)`
 * hears the other player's controls for tick k. Returns null where WebRTC isn't available.
 */
export function makePeer({ me, ice, send, onInput, onState = () => {} }) {
  if (typeof RTCPeerConnection === 'undefined' || !Array.isArray(ice)) return null;
  let pc, ch = null, rtt = 0, open = false, pinger = 0, closed = false;
  const early = []; // candidates that came before the description
  const recent = []; // our last few changes, sent again each time in case one is lost
  try { pc = new RTCPeerConnection({ iceServers: iceServers(ice) }); } catch { return null; }
  const attach = (c) => {
    ch = c;
    ch.onopen = () => {
      open = true; onState(true);
      pinger = setInterval(() => { if (ch.readyState === 'open') ch.send(JSON.stringify({ p: performance.now() })); }, 1000);
    };
    ch.onclose = () => { open = false; clearInterval(pinger); onState(false); };
    ch.onmessage = (e) => {
      let m;
      try { m = JSON.parse(e.data); } catch { return; }
      if (typeof m.p === 'number') ch.send(JSON.stringify({ q: m.p }));
      else if (typeof m.q === 'number') rtt = performance.now() - m.q;
      else if (Array.isArray(m.c)) for (const c of m.c) if (Array.isArray(c) && Number.isInteger(c[0]) && Array.isArray(c[1])) onInput(c[0], c[1]);
    };
  };
  pc.onicecandidate = (e) => { if (e.candidate) send({ ice: e.candidate.toJSON() }); };
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') { open = false; onState(false); } };
  // unordered and never resent: a lost one is covered by the next, and by the server
  if (me === 0) {
    attach(pc.createDataChannel('in', { ordered: false, maxRetransmits: 0 }));
    pc.createOffer().then((o) => pc.setLocalDescription(o)).then(() => send({ sdp: pc.localDescription.toJSON() })).catch(() => {});
  } else {
    pc.ondatachannel = (e) => attach(e.channel);
  }
  return {
    get open() { return open; },
    /** The round trip between the two players, in ms (0 until known). */
    get rtt() { return open ? rtt : 0; },
    /** A handshake message from the other player, via the server. */
    async handle(d) {
      if (closed || !d) return;
      try {
        if (d.sdp) {
          await pc.setRemoteDescription(d.sdp);
          if (d.sdp.type === 'offer') { await pc.setLocalDescription(await pc.createAnswer()); send({ sdp: pc.localDescription.toJSON() }); }
          for (const c of early.splice(0)) await pc.addIceCandidate(c);
        } else if (d.ice) {
          if (pc.remoteDescription) await pc.addIceCandidate(d.ice); else early.push(d.ice);
        }
      } catch { /* a bad message: the server's path still works */ }
    },
    /** Our controls, from tick k. */
    input(k, i) {
      recent.push([k, i]);
      if (recent.length > 3) recent.shift();
      if (open && ch.readyState === 'open') { try { ch.send(JSON.stringify({ c: recent })); } catch { /* full or closing */ } }
    },
    close() { closed = true; clearInterval(pinger); try { ch?.close(); pc.close(); } catch { /* already */ } },
  };
}
