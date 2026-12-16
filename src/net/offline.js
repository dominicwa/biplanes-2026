// online.js as it is in a build with no online play (GitHub Pages, the release zip): the same
// names, and a connection that's never available, so the game shows no Online button.
const none = () => {};
export function makeNet() {
  return {
    available: false, server: null, connected: false, rtt: 0, name: '', mine: false,
    connect: none, checkName: none, login: none, logout: none, getData: none, setData: none,
    taunt: none, quick: none, host: none, join: none, cancel: none, leave: none, again: none,
    desync: none, rtc: none, input: none, close: none,
    scoreboard: () => Promise.reject(new Error('no server')),
  };
}
export const makePlayback = () => { throw new Error('no online play in this build'); };
export const makePeer = makePlayback;
export const errorText = () => '';
export const loginText = () => '';
// no Pilot Server: no Exit Game, and the game fills the window
export const pageSettings = () => ({ exit: null, shape: 0, frame: null });
