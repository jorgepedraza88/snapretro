/**
 * Checks the WCAG 2 contrast of the theme tokens in src/globals.css, in light and dark mode.
 * Run with `pnpm check:contrast`; it exits with an error if a pair is below its minimum.
 *
 * Colors are converted from OKLCH to sRGB (clamped to the sRGB gamut, as on a standard
 * display). Translucent colors (`/ 10%` in the CSS, or Tailwind's `bg-x/10`) are blended over
 * the surface they sit on, as the browser does.
 */
import { readFileSync } from 'node:fs';

type Rgb = [number, number, number]; // gamma-encoded sRGB, 0..1
type Mode = 'light' | 'dark';
type Tokens = Record<string, string>;

interface Check {
  fg: string;
  bg: string;
  /** Alpha applied to `bg` (a token) over `over` (another token), e.g. `bg-destructive/10`. */
  bgAlpha?: number;
  over?: string;
  min: number;
  label: string;
}

const TEXT = 4.5;
const UI = 3;

const cssPath = new URL('../src/globals.css', import.meta.url);
const css = readFileSync(cssPath, 'utf8');

function readBlock(selector: string): Tokens {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) {
    throw new Error(`No "${selector}" block in globals.css`);
  }
  const body = css.slice(start, css.indexOf('}', start));
  const tokens: Tokens = {};
  for (const match of body.matchAll(/--([\w-]+):\s*([^;]+);/g)) {
    tokens[match[1]] = match[2].trim();
  }
  return tokens;
}

const light = readBlock(':root');
const themes: Record<Mode, Tokens> = { light, dark: { ...light, ...readBlock('.dark') } };

function parseOklch(value: string): { rgb: Rgb; alpha: number; inGamut: boolean } {
  const match = value.match(
    /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*(?:\/\s*([\d.]+)(%?))?\s*\)$/
  );
  if (!match) {
    throw new Error(`Unsupported color "${value}" (expected oklch(L C H [/ A]))`);
  }
  const [, l, c, h, a, percent] = match;
  const L = Number(l);
  const hue = (Number(h) * Math.PI) / 180;
  const A = Number(c) * Math.cos(hue);
  const B = Number(c) * Math.sin(hue);

  const l_ = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m_ = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s_ = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;

  const linear = [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_
  ];
  const inGamut = linear.every((v) => v >= -0.0005 && v <= 1.0005);
  const rgb = linear.map((v) => {
    const x = Math.min(1, Math.max(0, v));
    return x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
  }) as Rgb;

  const alpha = a === undefined ? 1 : Number(a) / (percent ? 100 : 1);
  return { rgb, alpha, inGamut };
}

function blend(top: Rgb, alpha: number, bottom: Rgb): Rgb {
  return top.map((v, i) => v * alpha + bottom[i] * (1 - alpha)) as Rgb;
}

function luminance([r, g, b]: Rgb) {
  const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(a: Rgb, b: Rgb) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** A token as an opaque color, blending translucent tokens over `over`. */
function resolve(tokens: Tokens, name: string, over = 'background'): Rgb {
  const value = tokens[name];
  if (!value) {
    throw new Error(`Unknown token --${name}`);
  }
  const { rgb, alpha } = parseOklch(value);
  return alpha < 1 ? blend(rgb, alpha, resolve(tokens, over)) : rgb;
}

const surfaces = ['background', 'card', 'popover'];

/** Text in color `token` on a `bg-{token}/10` or `/15` tint over each surface. */
function tinted(token: string, label: string): Check[] {
  return surfaces.flatMap((over) =>
    [0.1, 0.15].map((bgAlpha) => ({ fg: token, bg: token, bgAlpha, over, min: TEXT, label }))
  );
}

const checks: Check[] = [
  // Text on its own surface
  { fg: 'foreground', bg: 'background', min: TEXT, label: 'body text' },
  { fg: 'card-foreground', bg: 'card', min: TEXT, label: 'card text' },
  { fg: 'popover-foreground', bg: 'popover', min: TEXT, label: 'popover text' },
  { fg: 'foreground', bg: 'surface', min: TEXT, label: 'text on a column' },
  { fg: 'foreground', bg: 'muted', min: TEXT, label: 'text on muted' },
  { fg: 'primary-foreground', bg: 'primary', min: TEXT, label: 'primary button' },
  ...surfaces.map((over) => ({
    fg: 'primary-foreground',
    bg: 'primary',
    bgAlpha: 0.9,
    over,
    min: TEXT,
    label: 'primary button hover (bg-primary/90)'
  })),
  { fg: 'secondary-foreground', bg: 'secondary', min: TEXT, label: 'secondary button' },
  { fg: 'accent-foreground', bg: 'accent', min: TEXT, label: 'menu item hover' },
  // Colored text on the surfaces
  ...['background', 'card', 'popover', 'muted', 'surface'].map((bg) => ({
    fg: 'muted-foreground',
    bg,
    min: TEXT,
    label: 'secondary text'
  })),
  ...surfaces.map((bg) => ({ fg: 'primary', bg, min: TEXT, label: 'link / primary text' })),
  ...surfaces.map((bg) => ({ fg: 'destructive', bg, min: TEXT, label: 'error text' })),
  // Tinted backgrounds: `bg-x/10`, and `bg-x/15` on hover (keep components within these)
  ...tinted('destructive', 'destructive button'),
  ...tinted('primary', 'voted post badge'),
  // Non-text: focus rings, icons, solid buttons against the page
  ...surfaces.map((bg) => ({ fg: 'ring', bg, min: UI, label: 'focus ring' })),
  ...surfaces.map((bg) => ({ fg: 'primary', bg, min: UI, label: 'primary button edge' })),
  ...['background', 'card'].map((bg) => ({ fg: 'warning', bg, min: UI, label: 'warning icon' }))
];

let failures = 0;

for (const mode of ['light', 'dark'] as const) {
  const tokens = themes[mode];
  console.log(`\n${mode.toUpperCase()}`);

  for (const [name, value] of Object.entries(tokens)) {
    if (value.startsWith('oklch') && !parseOklch(value).inGamut) {
      console.log(`  note: --${name} is outside sRGB; checked at its clamped sRGB value`);
    }
  }

  for (const check of checks) {
    const background =
      check.bgAlpha === undefined
        ? resolve(tokens, check.bg)
        : blend(resolve(tokens, check.bg), check.bgAlpha, resolve(tokens, check.over!));
    const ratio = contrast(resolve(tokens, check.fg, check.bg), background);
    const ok = ratio >= check.min;
    if (!ok) {
      failures += 1;
    }
    const bgLabel =
      check.bgAlpha === undefined
        ? check.bg
        : `${check.bg}/${check.bgAlpha * 100} on ${check.over}`;
    console.log(
      `  ${ok ? 'ok  ' : 'FAIL'} ${ratio.toFixed(2).padStart(5)}:1 (min ${check.min})  ${check.fg} on ${bgLabel} — ${check.label}`
    );
  }
}

if (failures > 0) {
  console.error(`\n${failures} pair(s) below the WCAG minimum.`);
  process.exit(1);
}

console.log('\nAll pairs meet WCAG AA.');
