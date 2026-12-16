// Everything the game uses for online play, in one place. A build that isn't for a Pilot
// Server (GitHub Pages, the release zip) swaps this module for offline.js, so none of the
// online code goes into it. test/net.test.js checks the two offer the same things.
export { makeNet, makePlayback, errorText, loginText } from './client.js';
export { makePeer } from './peer.js';
export { pageSettings } from './page.js';
