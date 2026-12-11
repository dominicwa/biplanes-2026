package biplanes

import "encoding/json"

// The peer-to-peer handshake: WebRTC offers, answers and ICE candidates, passed between the
// two players of a running match as they come. The server doesn't read them. Each player may
// pass rtcMax of them a match, up to rtcBytes each.
const (
	rtcMax   = 64
	rtcBytes = 8 << 10
)

func (p *Port) rtc(c *conn, d json.RawMessage) {
	if len(d) == 0 || len(d) > rtcBytes || !p.Settings().PeerToPeer {
		return
	}
	p.mu.Lock()
	r := c.room
	var other *conn
	if r != nil && r.match != nil && !r.match.isDone() && c.rtcSent < rtcMax {
		for _, o := range r.match.conns {
			if o != c {
				other = o
			}
		}
		c.rtcSent++
	}
	p.mu.Unlock()
	if other != nil {
		other.send(map[string]any{"t": "rtc", "d": d})
	}
}
