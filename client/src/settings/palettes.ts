// Color settings (#79): the palettes, custom colors, and the contrast rules. Pure functions (no DOM), so
// every palette's contrast and colorblind safety is unit tested.
//
// Every color in the app is a CSS variable (index.css). A palette is a value for each of the colors below;
// the rest (the tints behind done rows and errors, borders, the text on a filled button) are worked out
// from them, so a custom palette only needs these.

export type ScreenRole = 'accent' | 'done' | 'danger' | 'bg' | 'surface' | 'text' | 'textMuted'
export type LiftRole = 'squat' | 'bench' | 'deadlift' | 'accessory' // the label on each exercise card
export type ColorRole = ScreenRole | LiftRole
export type Colors = Record<ColorRole, string> // each '#rrggbb'

export type PaletteId = 'default' | 'red-green' | 'blue-yellow' | 'high-contrast' | 'custom'

export type Palette = {
  id: Exclude<PaletteId, 'custom'>
  name: string
  description: string
  colors: Colors
  border?: string // --border when it shouldn't be worked out from the cards' color (high contrast)
}

// The lift labels, as before #79: the main lifts in the accent color, accessories in the secondary text's.
const withLifts = (c: Record<ScreenRole, string>): Colors => ({
  ...c,
  squat: c.accent,
  bench: c.accent,
  deadlift: c.accent,
  accessory: c.textMuted,
})

// Today's colors: the same values as index.css (a test checks they match).
export const DEFAULT_COLORS: Colors = withLifts({
  accent: '#f59e0b',
  done: '#22c55e',
  danger: '#fca5a5',
  bg: '#0f172a',
  surface: '#1e293b',
  text: '#e2e8f0',
  textMuted: '#94a3b8',
})

// The colorblind palettes were chosen by measuring, not by eye: under a simulation of the color blindness
// they're for, done, errors and the accent stay clearly apart (palettes.test.ts checks it).
export const PALETTES: Palette[] = [
  { id: 'default', name: 'Default', description: 'Amber, green and red.', colors: DEFAULT_COLORS },
  {
    id: 'red-green',
    name: 'Red-green safe',
    description: 'For red-green color blindness: done in blue, errors in coral.',
    colors: withLifts({ ...DEFAULT_COLORS, done: '#56b4e9', danger: '#ffb199' }), // Okabe–Ito sky blue
  },
  {
    id: 'blue-yellow',
    name: 'Blue-yellow safe',
    description: 'For blue-yellow color blindness: coral, teal and lavender.',
    colors: withLifts({ ...DEFAULT_COLORS, accent: '#f87171', done: '#5eead4', danger: '#e9d5ff' }),
  },
  {
    id: 'high-contrast',
    name: 'High contrast',
    description: 'Black background, white text, brighter colors and borders.',
    colors: withLifts({ accent: '#ffc53d', done: '#4ade80', danger: '#ffb4b4', bg: '#000000', surface: '#141414', text: '#ffffff', textMuted: '#d4d4d8' }),
    border: '#71717a',
  },
]

// The custom pickers: each part of the screen, and what it colors. Lift labels are listed apart.
export type RoleInfo<R> = { role: R; label: string; describes: string }
export const SCREEN_ROLES: RoleInfo<ScreenRole>[] = [
  { role: 'accent', label: 'Buttons and links', describes: 'Main buttons, links, and rows partly done' },
  { role: 'done', label: 'Done', describes: 'Done rows and their ✓' },
  { role: 'danger', label: 'Errors', describes: 'Error messages and “Not in the sheet yet”' },
  { role: 'bg', label: 'Background', describes: 'Behind everything' },
  { role: 'surface', label: 'Cards', describes: 'Exercise cards and the logging sheet' },
  { role: 'text', label: 'Text', describes: 'Names, numbers and headings' },
  { role: 'textMuted', label: 'Secondary text', describes: 'Hints, dates and “Not logged”' },
]
export const LIFT_ROLES: RoleInfo<LiftRole>[] = [
  { role: 'squat', label: 'Squat', describes: 'The Squat label on squat cards' },
  { role: 'bench', label: 'Bench', describes: 'The Bench label on bench cards' },
  { role: 'deadlift', label: 'Deadlift', describes: 'The Deadlift label on deadlift cards' },
  { role: 'accessory', label: 'Accessory', describes: 'The Accessory label on everything else' },
]
export const ROLES: RoleInfo<ColorRole>[] = [...SCREEN_ROLES, ...LIFT_ROLES]

// ---- Contrast (WCAG 2) ----

export const isHexColor = (s: unknown): s is string => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s)

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))

export function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

// 1 (the same) to 21 (black on white).
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

// Text has to reach 4.5:1 (WCAG AA). Every role but the two backgrounds is used for text somewhere
// ("Done", error messages, links, the lift labels), so all are held to it, on whatever they're drawn on.
export const TEXT_CONTRAST = 4.5 // WCAG AA for normal-size text

// Text colors, and what each is drawn on. Lift labels only ever sit on a card.
const DRAWN_ON: [ColorRole, ('bg' | 'surface')[]][] = [
  ['accent', ['bg', 'surface']],
  ['done', ['bg', 'surface']],
  ['danger', ['bg', 'surface']],
  ['text', ['bg', 'surface']],
  ['textMuted', ['bg', 'surface']],
  ['squat', ['surface']],
  ['bench', ['surface']],
  ['deadlift', ['surface']],
  ['accessory', ['surface']],
]
const PLACE = { bg: 'background', surface: 'cards' }

// A warning per color too close to what it's drawn on to read easily, with which way to move it:
// "Hard to read on the cards: 3.1:1 contrast (4.5:1 or more reads easily). Try a lighter color."
// The backgrounds have no warning of their own: a bad background shows up on the colors drawn on it.
export function contrastWarnings(colors: Colors): Partial<Record<ColorRole, string>> {
  const warnings: Partial<Record<ColorRole, string>> = {}
  for (const [role] of DRAWN_ON) {
    const worst = worstPlace(colors, role, colors[role])!
    if (worst.ratio < TEXT_CONTRAST) {
      warnings[role] =
        `Hard to read on the ${PLACE[worst.place]}: ${worst.ratio.toFixed(1)}:1 contrast ` +
        `(${TEXT_CONTRAST}:1 or more reads easily). Try a ${fixDirection(colors, role)} color.`
    }
  }
  return warnings
}

// What `hex` would be drawn on, as `role`, with the lowest contrast. null for the backgrounds.
function worstPlace(colors: Colors, role: ColorRole, hex: string) {
  const places = DRAWN_ON.find(([r]) => r === role)?.[1] ?? []
  const ratios = places.map((place) => ({ place, ratio: contrast(hex, colors[place]) }))
  return ratios.sort((a, b) => a.ratio - b.ratio)[0] ?? null
}

// Which way a too-faint color should move: away from what it's hardest to read on.
function fixDirection(colors: Colors, role: ColorRole): 'lighter' | 'darker' {
  const worst = worstPlace(colors, role, colors[role])!
  return luminance(colors[role]) >= luminance(colors[worst.place]) ? 'lighter' : 'darker'
}

// ---- Suggestions and presets for the custom pickers ----

const STRONG_CONTRAST = 7 // WCAG AAA: the second, bolder suggestion

// For a color with a warning: the same color (same hue and saturation) made just light (or dark) enough
// to read, and a bolder version at 7:1. Up to two, both readable; none when the color already reads.
export function suggestFixes(colors: Colors, role: ColorRole): string[] {
  const worst = worstPlace(colors, role, colors[role])
  if (!worst || worst.ratio >= TEXT_CONTRAST) return []
  const [h, s, l] = toHsl(colors[role])
  const readsAt = (hex: string) => worstPlace(colors, role, hex)!.ratio
  const search = (step: number) => {
    const found: string[] = []
    for (const target of [TEXT_CONTRAST, STRONG_CONTRAST]) {
      for (let lightness = l; lightness >= 0 && lightness <= 100; lightness += step) {
        const hex = fromHsl(h, s, lightness)
        if (readsAt(hex) >= target) {
          found.push(hex)
          break
        }
      }
    }
    return found
  }
  // The way the warning says first; the other way if that can't get there (a mid-gray background)
  const preferred = fixDirection(colors, role) === 'lighter' ? 0.5 : -0.5
  const found = search(preferred).length ? search(preferred) : search(-preferred)
  return [...new Set(found)]
}

export type Preset = { name: string; hex: string }

// Bright colors for a dark page, deep ones for a light page: a picker shows whichever of them read.
const BRIGHT: Preset[] = [
  { name: 'Red', hex: '#f87171' },
  { name: 'Orange', hex: '#fb923c' },
  { name: 'Amber', hex: '#f59e0b' },
  { name: 'Yellow', hex: '#facc15' },
  { name: 'Lime', hex: '#a3e635' },
  { name: 'Green', hex: '#22c55e' },
  { name: 'Teal', hex: '#2dd4bf' },
  { name: 'Sky blue', hex: '#38bdf8' },
  { name: 'Blue', hex: '#60a5fa' },
  { name: 'Indigo', hex: '#818cf8' },
  { name: 'Purple', hex: '#c084fc' },
  { name: 'Pink', hex: '#f472b6' },
  { name: 'Peach', hex: '#fca5a5' },
  { name: 'White', hex: '#ffffff' },
  { name: 'Light gray', hex: '#cbd5e1' },
  { name: 'Gray', hex: '#94a3b8' },
]
const DEEP: Preset[] = [
  { name: 'Dark red', hex: '#b91c1c' },
  { name: 'Dark orange', hex: '#c2410c' },
  { name: 'Dark amber', hex: '#b45309' },
  { name: 'Olive', hex: '#4d7c0f' },
  { name: 'Dark green', hex: '#15803d' },
  { name: 'Dark teal', hex: '#0f766e' },
  { name: 'Dark blue', hex: '#1d4ed8' },
  { name: 'Dark indigo', hex: '#4338ca' },
  { name: 'Dark purple', hex: '#7e22ce' },
  { name: 'Dark pink', hex: '#be185d' },
  { name: 'Black', hex: '#000000' },
  { name: 'Slate', hex: '#475569' },
]
const BACKGROUNDS: Preset[] = [
  { name: 'Navy', hex: '#0f172a' },
  { name: 'Slate', hex: '#1e293b' },
  { name: 'Black', hex: '#000000' },
  { name: 'Charcoal', hex: '#141414' },
  { name: 'Dark gray', hex: '#27272a' },
  { name: 'Dark brown', hex: '#1c1917' },
  { name: 'Deep blue', hex: '#172554' },
  { name: 'Deep green', hex: '#052e16' },
  { name: 'Deep purple', hex: '#2e1065' },
  { name: 'Deep red', hex: '#450a0a' },
  { name: 'Light gray', hex: '#e2e8f0' },
  { name: 'White', hex: '#ffffff' },
]

// The presets offered for a color. Text colors: only those that read on the current background and cards
// (so picking one never brings a warning). Backgrounds: all of them (the warnings show what they affect).
export function presetsFor(colors: Colors, role: ColorRole): Preset[] {
  if (role === 'bg' || role === 'surface') return BACKGROUNDS
  return [...BRIGHT, ...DEEP].filter((p) => worstPlace(colors, role, p.hex)!.ratio >= TEXT_CONTRAST)
}

// Black or white, whichever reads on `fill` (the ✓ on the picked swatch).
export const readableOn = (fill: string) => (contrast(fill, '#000000') >= contrast(fill, '#ffffff') ? '#000000' : '#ffffff')

function toHsl(hex: string): [number, number, number] {
  const [r, g, b] = channels(hex).map((v) => v / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l * 100]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s * 100, l * 100]
}

function fromHsl(h: number, s: number, l: number): string {
  const [sat, light] = [s / 100, l / 100]
  const a = sat * Math.min(light, 1 - light)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    return Math.round(255 * (light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
  }
  return `#${[f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

// ---- The CSS variables ----

const rgba = (hex: string, alpha: number) => `rgba(${channels(hex).join(', ')}, ${alpha})`

// a mixed toward b by `amount` (0–1).
function mix(a: string, b: string, amount: number): string {
  const [x, y] = [channels(a), channels(b)]
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * amount).toString(16).padStart(2, '0')).join('')}`
}

// Text on a color fill (a button, a done circle): the page background when it's readable there (as today),
// otherwise black or white, whichever reads better.
function textOn(fill: string, bg: string): string {
  return contrast(fill, bg) >= TEXT_CONTRAST ? bg : readableOn(fill)
}

// Every variable a palette sets: the colors, and what's worked out from them.
export function cssVariables(colors: Colors, border?: string): Record<string, string> {
  const raised = mix(colors.surface, colors.text, 0.15)
  return {
    '--bg': colors.bg,
    '--surface': colors.surface,
    '--surface-raised': raised, // fills: circles, pressed rows, the picked layout
    '--border': border ?? raised, // lines and outlines; brighter in high contrast, where nothing reads on it
    '--text': colors.text,
    '--text-muted': colors.textMuted,
    '--accent': colors.accent,
    '--on-accent': textOn(colors.accent, colors.bg),
    '--done': colors.done,
    '--on-done': textOn(colors.done, colors.bg),
    '--done-bg': rgba(colors.done, 0.12),
    '--danger': colors.danger,
    '--danger-bg': rgba(colors.danger, 0.15),
    '--lift-squat': colors.squat,
    '--lift-bench': colors.bench,
    '--lift-deadlift': colors.deadlift,
    '--lift-accessory': colors.accessory,
  }
}

export const THEME_VARIABLES = Object.keys(cssVariables(DEFAULT_COLORS))

// ---- What's saved ----

export type ColorSettings = { palette: PaletteId; custom: Colors | null }
export const DEFAULT_SETTINGS: ColorSettings = { palette: 'default', custom: null }

const PALETTE_IDS: PaletteId[] = ['default', 'red-green', 'blue-yellow', 'high-contrast', 'custom']

// Whatever was in storage, checked: anything unexpected (an old or hand-edited value) means Default.
export function readSettings(raw: string | null): ColorSettings {
  try {
    const value = JSON.parse(raw ?? 'null') as { palette?: unknown; custom?: unknown } | null
    if (!value || !PALETTE_IDS.includes(value.palette as PaletteId)) return DEFAULT_SETTINGS
    const saved = value.custom as Partial<Colors> | null | undefined
    // Lift labels came later: a custom palette saved without them gets them as they looked then.
    const custom = saved && isHexColor(saved.accent) && isHexColor(saved.textMuted) ? { ...withLifts(saved as Colors), ...saved } : saved
    const validCustom = custom && ROLES.every(({ role }) => isHexColor(custom[role])) ? (custom as Colors) : null
    if (value.palette === 'custom' && !validCustom) return DEFAULT_SETTINGS
    return { palette: value.palette as PaletteId, custom: validCustom }
  } catch {
    return DEFAULT_SETTINGS
  }
}

// The variables to set for the settings. null: Default, so nothing is set and index.css decides.
export function variablesFor(settings: ColorSettings): Record<string, string> | null {
  if (settings.palette === 'default') return null
  if (settings.palette === 'custom') return settings.custom ? cssVariables(settings.custom) : null
  const palette = PALETTES.find((p) => p.id === settings.palette)!
  return cssVariables(palette.colors, palette.border)
}

// The colors the settings show (and the custom pickers start from).
export function colorsFor(settings: ColorSettings): Colors {
  if (settings.palette === 'custom' && settings.custom) return settings.custom
  return PALETTES.find((p) => p.id === settings.palette)?.colors ?? DEFAULT_COLORS
}
