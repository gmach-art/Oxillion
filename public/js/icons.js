// 16x16 tier badges, drawn as text and painted onto small canvases.

const COLOURS = {
  k: '#17151f', w: '#ffffff', s: '#c9ccd6', g: '#8fa5cb', b: '#3f6fb5', c: '#4de3ff', d: '#16758a',
  o: '#ff9f43', n: '#8a5a33', r: '#ff5252', m: '#9f1220', p: '#a98bff', v: '#5b3fa8', y: '#ffd166',
  e: '#1f7a4d', t: '#8a7a6a', f: '#5f6f9a',
};

const ART = {
  fresher: [ // backpack
    '................', '.....gggggg.....', '....gg....gg....', '...gggggggggg...', '..gggggggggggg..', '..gwwggggggwwg..',
    '..gggggggggggg..', '..ggkkkkkkkkgg..', '.ggbbbbbbbbbbgg.', '.ggbbbbyybbbbgg.', '.ggbbbbyybbbbgg.', '.ggbbbbbbbbbbgg.',
    '.ggbbbbbbbbbbgg.', '..gggggggggggg..', '..kkkkkkkkkkkk..', '................'],
  hack: [ // ballot box
    '................', '......wwww......', '.....wwwwww.....', '.....wwrrww.....', '.....wrwwww.....', '..oooookkooooo..',
    '.oooookkkkooooo.', '.oooooooooooooo.', '.onnnnnnnnnnnno.', '.onnnnowwonnnno.', '.onnnnowwonnnno.', '.onnnnowwonnnno.',
    '.onnnnnnnnnnnno.', '.oooooooooooooo.', '..kkkkkkkkkkkk..', '................'],
  undergrad: [ // stack of books
    '................', '................', '...cccccccccc...', '..cwwwwwwwwwcc..', '..ccccccccccc...', '.oooooooooooo...',
    '.owwwwwwwwwwoo..', '.oooooooooooo...', '...cccccccccccc.', '..cwwwwwwwwwwcc.', '...cccccccccccc.', '.rrrrrrrrrrrr...',
    '.rwwwwwwwwwwrr..', '.rrrrrrrrrrrr...', '................', '................'],
  dphil: [ // conical flask
    '.....ssssss.....', '......s..s......', '......s..s......', '......s..s......', '......s..s......', '.....s....s.....',
    '.....s.r..s.....', '....s....r.s....', '....srrrrrrs....', '...srrrrrrrrs...', '...srrwrrrrrs...', '..srrwrrrrrrrs..',
    '..srrrrrrrrrrs..', '..smmmmmmmmmms..', '...ssssssssss...', '................'],
  tenured: [ // mortarboard
    '................', '.......pp.......', '.....pppppp.....', '...pppppppppp...', '.pppppppppppppp.', '...pppppppppp.y.',
    '...v.pppppp.v.y.', '...vvv.pp.vvv.y.', '...vvvvvvvvvv.y.', '...vvvvvvvvvv.y.', '...vvvvvvvvvvyyy', '....vvvvvvvv.yyy',
    '..............y.', '................', '................', '................'],
  allsouls: [ // the mallard
    '................', '.....eeee.......', '....eeeeee......', '....ekeeee......', '.yyyyeeeee......', '..yyeeeeee......',
    '.....eeee.......', '.....wwww....t..', '.....ttttttttt..', '....ttfffffftt..', '....tfffffffft..', '....ttcccfffst..',
    '.....tttttttt...', '......tttttt....', '.......o..o.....', '......oo.oo.....'],
  miss: [ // flat battery
    '................', '................', '................', '.gggggggggggg...', '.g..........g...', '.g.rr.......gg..',
    '.g.rr.......gg..', '.g.rr.......gg..', '.g.rr.......gg..', '.g..........g...', '.gggggggggggg...', '................',
    '................', '................', '................', '................'],
};

export function tierIcon(tier, size = 32) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 16;
  canvas.className = 'tier-icon';
  canvas.style.width = canvas.style.height = `${size}px`;
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  ART[tier].forEach((row, y) => [...row].forEach((key, x) => {
    if (!COLOURS[key]) return;
    ctx.fillStyle = COLOURS[key];
    ctx.fillRect(x, y, 1, 1);
  }));
  return canvas;
}
