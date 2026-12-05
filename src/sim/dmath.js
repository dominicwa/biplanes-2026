// Maths that gives the same answer, to the last bit, in every browser and on the server.
//
// Math.sin, Math.cos, Math.atan2, Math.exp and friends are allowed to differ in their last bit
// from one JavaScript engine (or build) to the next, and they do. Online, two copies of the game
// must stay exactly in step, so the simulation uses these instead: only + - * / and Math.sqrt,
// which IEEE 754 pins down exactly. The polynomials are fdlibm's (Sun Microsystems, freely
// usable), good to a unit or so in the last place. Math.abs, min, max, floor, round, sign and
// sqrt are exact everywhere and stay as they are.

const PIO2_HI = 1.57079632673412561417e+00; // the first 33 bits of pi/2
const PIO2_LO = 6.07710050650619224932e-11; // pi/2 - PIO2_HI
const INV_PIO2 = 6.36619772367581382433e-01;
const PI = 3.141592653589793;

// sin and cos on [-pi/4, pi/4]
const S1 = -1.66666666666666324348e-01, S2 = 8.33333333332248946124e-03, S3 = -1.98412698298579493134e-04,
  S4 = 2.75573137070700676789e-06, S5 = -2.50507602534068634195e-08, S6 = 1.58969099521155010221e-10;
const C1 = 4.16666666666666019037e-02, C2 = -1.38888888888741095749e-03, C3 = 2.48015872894767294178e-05,
  C4 = -2.75573143513906633035e-07, C5 = 2.08757232129817482790e-09, C6 = -1.13596475577881948265e-11;
const ksin = (x) => { const z = x * x; return x + z * x * (S1 + z * (S2 + z * (S3 + z * (S4 + z * (S5 + z * S6))))); };
const kcos = (x) => {
  const z = x * x, hz = 0.5 * z, w = 1 - hz;
  return w + (((1 - w) - hz) + z * z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6))))));
};

/** x reduced to [-pi/4, pi/4], and which quarter turn it came from (0 to 3). */
function reduce(x) {
  const n = Math.round(x * INV_PIO2);
  return [(x - n * PIO2_HI) - n * PIO2_LO, ((n % 4) + 4) % 4];
}

export function sin(x) {
  if (!Number.isFinite(x)) return NaN;
  if (Math.abs(x) < 0.7853981633974483) return ksin(x);
  const [y, q] = reduce(x);
  return q === 0 ? ksin(y) : q === 1 ? kcos(y) : q === 2 ? -ksin(y) : -kcos(y);
}

export function cos(x) {
  if (!Number.isFinite(x)) return NaN;
  if (Math.abs(x) < 0.7853981633974483) return kcos(x);
  const [y, q] = reduce(x);
  return q === 0 ? kcos(y) : q === 1 ? -ksin(y) : q === 2 ? -kcos(y) : ksin(y);
}

// atan
const ATAN_HI = [4.63647609000806093515e-01, 7.85398163397448278999e-01, 9.82793723247329054082e-01, 1.57079632679489655800e+00];
const ATAN_LO = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];
const AT = [3.33333333333329318027e-01, -1.99999999998764832476e-01, 1.42857142725034663711e-01, -1.11111104054623557880e-01,
  9.09088713343650656196e-02, -7.69187620504482999495e-02, 6.66107313738753120669e-02, -5.83357013379057348645e-02,
  4.97687799461593236017e-02, -3.65315727442169155270e-02, 1.62858201153657823623e-02];

export function atan(x) {
  if (Number.isNaN(x)) return NaN;
  const neg = x < 0;
  let a = Math.abs(x), id = -1;
  if (a >= 7.378697629483821e19) return neg ? -ATAN_HI[3] : ATAN_HI[3];
  if (a >= 0.4375) {
    if (a < 1.1875) {
      if (a < 0.6875) { id = 0; a = (2 * a - 1) / (2 + a); } else { id = 1; a = (a - 1) / (a + 1); }
    } else if (a < 2.4375) { id = 2; a = (a - 1.5) / (1 + 1.5 * a); } else { id = 3; a = -1 / a; }
  } else if (a < 7.450580596923828e-9) return x;
  const z = a * a, w = z * z;
  const s1 = z * (AT[0] + w * (AT[2] + w * (AT[4] + w * (AT[6] + w * (AT[8] + w * AT[10])))));
  const s2 = w * (AT[1] + w * (AT[3] + w * (AT[5] + w * (AT[7] + w * AT[9]))));
  if (id < 0) return neg ? -(a - a * (s1 + s2)) : a - a * (s1 + s2);
  const r = ATAN_HI[id] - ((a * (s1 + s2) - ATAN_LO[id]) - a);
  return neg ? -r : r;
}

export function atan2(y, x) {
  if (Number.isNaN(x) || Number.isNaN(y)) return NaN;
  const yneg = y < 0 || Object.is(y, -0);
  if (y === 0) return x > 0 || Object.is(x, 0) ? y : yneg ? -PI : PI;
  if (x === 0) return yneg ? -PI / 2 : PI / 2;
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    if (!Number.isFinite(y)) {
      const r = !Number.isFinite(x) ? (x > 0 ? PI / 4 : 3 * PI / 4) : PI / 2;
      return yneg ? -r : r;
    }
    return x > 0 ? (yneg ? -0 : 0) : yneg ? -PI : PI;
  }
  const t = atan(Math.abs(y / x));
  const r = x > 0 ? t : PI - t;
  return yneg ? -r : r;
}

export function asin(x) {
  if (!(Math.abs(x) <= 1)) return NaN;
  return atan2(x, Math.sqrt((1 - x) * (1 + x)));
}

// exp
const LN2_HI = 6.93147180369123816490e-01, LN2_LO = 1.90821492927058770002e-10, INV_LN2 = 1.44269504088896338700e+00;
const P1 = 1.66666666666666019037e-01, P2 = -2.77777777770155933842e-03, P3 = 6.61375632143793436117e-05,
  P4 = -1.65339022054652515390e-06, P5 = 4.13813679705723846039e-08;
const bits = new DataView(new ArrayBuffer(8));
/** 2 to the power k, exactly (k a whole number in the normal range). */
function pow2(k) { bits.setUint32(0, (k + 1023) << 20); bits.setUint32(4, 0); return bits.getFloat64(0); }

export function exp(x) {
  if (Number.isNaN(x)) return NaN;
  if (x > 709.78) return Infinity;
  if (x < -708) return 0;
  const k = Math.round(x * INV_LN2);
  const hi = x - k * LN2_HI, lo = k * LN2_LO, r = hi - lo;
  const t = r * r, c = r - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
  const y = 1 - ((lo - (r * c) / (2 - c)) - hi);
  return k === 0 ? y : y * pow2(k);
}

/** The length of (x, y). */
export const hypot = (x, y) => Math.sqrt(x * x + y * y);
