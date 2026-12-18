import { describe, expect, it } from 'vitest'
import indexHtml from '../../index.html?raw'
import indexCss from '../index.css?raw'
import {
  type Colors,
  contrast,
  colorsFor,
  contrastWarnings,
  cssVariables,
  DEFAULT_COLORS,
  PALETTES,
  presetsFor,
  readSettings,
  suggestFixes,
  THEME_VARIABLES,
  variablesFor,
} from './palettes'

// ---- Color blindness, simulated (Machado et al. 2009, full severity), and color difference (CIELAB ΔE).
// The same kind of simulation as Chrome DevTools → Rendering → Emulate vision deficiencies.
const MATRICES = {
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
}
type Deficiency = keyof typeof MATRICES
const linear = (hex: string) =>
  [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
function seenAs(hex: string, deficiency: Deficiency): number[] {
  const c = linear(hex)
  const [r, g, b] = MATRICES[deficiency].map((row) => Math.min(1, Math.max(0, row[0] * c[0] + row[1] * c[1] + row[2] * c[2])))
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const [x, y, z] = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883]
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]
}
const difference = (a: string, b: string, deficiency: Deficiency) => {
  const [p, q] = [seenAs(a, deficiency), seenAs(b, deficiency)]
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
}
const palette = (id: string) => PALETTES.find((p) => p.id === id)!.colors
const CLEARLY_DIFFERENT = 40 // ΔE: well past "noticeably different" (about 10)

describe('the palettes (#79)', () => {
  it("index.html's theme-color is Default's background, so the bars match before the settings load (#102)", () => {
    expect(/<meta name="theme-color" content="(#[0-9a-f]{6})"/i.exec(indexHtml)?.[1]).toBe(DEFAULT_COLORS.bg)
  })

  it('every palette has a background for theme-color, a custom one too (#102)', () => {
    for (const p of PALETTES) expect(colorsFor({ palette: p.id, custom: null }).bg).toMatch(/^#[0-9a-f]{6}$/i)
    expect(colorsFor({ palette: 'custom', custom: { ...DEFAULT_COLORS, bg: '#101010' } }).bg).toBe('#101010')
  })

  it('Default is exactly the colors in index.css', () => {
    const cssVar = (name: string) => new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i').exec(indexCss)?.[1]?.toLowerCase()
    expect({
      accent: cssVar('accent'),
      done: cssVar('done'),
      danger: cssVar('danger'),
      bg: cssVar('bg'),
      surface: cssVar('surface'),
      text: cssVar('text'),
      textMuted: cssVar('text-muted'),
    }).toEqual({ ...DEFAULT_COLORS, squat: undefined, bench: undefined, deadlift: undefined, accessory: undefined })
    // the lift labels follow the accent and the secondary text, as DEFAULT_COLORS has them
    const refersTo = (name: string) => new RegExp(`--${name}:\\s*var\\(--([a-z-]+)\\)`).exec(indexCss)?.[1]
    expect([refersTo('lift-squat'), refersTo('lift-bench'), refersTo('lift-deadlift'), refersTo('lift-accessory')]).toEqual(['accent', 'accent', 'accent', 'text-muted'])
    expect([DEFAULT_COLORS.squat, DEFAULT_COLORS.bench, DEFAULT_COLORS.deadlift, DEFAULT_COLORS.accessory]).toEqual([DEFAULT_COLORS.accent, DEFAULT_COLORS.accent, DEFAULT_COLORS.accent, DEFAULT_COLORS.textMuted])
    expect(refersTo('border')).toBe('surface-raised')
  })

  it.each(PALETTES.map((p) => [p.name, p] as const))('%s: every color reads on the page and the cards (4.5:1)', (_, p) => {
    expect(contrastWarnings(p.colors)).toEqual({})
  })

  it.each(PALETTES.map((p) => [p.name, p] as const))('%s: text on buttons and done circles reads (4.5:1)', (_, p) => {
    const v = cssVariables(p.colors, p.border)
    expect(contrast(v['--on-accent'], v['--accent'])).toBeGreaterThanOrEqual(4.5)
    expect(contrast(v['--on-done'], v['--done'])).toBeGreaterThanOrEqual(4.5)
  })

  it.each(PALETTES.map((p) => [p.name, p] as const))('%s: text on the raised fills (circles, ± buttons) reads (4.5:1)', (_, p) => {
    expect(contrast(p.colors.text, cssVariables(p.colors, p.border)['--surface-raised'])).toBeGreaterThanOrEqual(4.5)
  })

  it('High contrast: every color at least 7:1 (WCAG AAA)', () => {
    const c = palette('high-contrast')
    for (const role of ['accent', 'done', 'danger', 'text', 'textMuted'] as const) {
      expect(Math.min(contrast(c[role], c.bg), contrast(c[role], c.surface)), role).toBeGreaterThanOrEqual(7)
    }
  })

  it.each(['protanopia', 'deuteranopia'] as const)('Red-green safe: done, errors and the accent stay clearly apart with %s', (d) => {
    const c = palette('red-green')
    expect(difference(c.done, c.danger, d)).toBeGreaterThan(CLEARLY_DIFFERENT)
    expect(difference(c.done, c.accent, d)).toBeGreaterThan(CLEARLY_DIFFERENT)
    expect(difference(c.danger, c.accent, d)).toBeGreaterThan(CLEARLY_DIFFERENT)
    // …and done vs error is a clear improvement on Default, which is the problem being solved
    expect(difference(c.done, c.danger, d)).toBeGreaterThan(difference(DEFAULT_COLORS.done, DEFAULT_COLORS.danger, d))
  })

  it('Blue-yellow safe: done, errors and the accent stay clearly apart with tritanopia', () => {
    const c = palette('blue-yellow')
    expect(difference(c.done, c.danger, 'tritanopia')).toBeGreaterThan(CLEARLY_DIFFERENT)
    expect(difference(c.done, c.accent, 'tritanopia')).toBeGreaterThan(CLEARLY_DIFFERENT)
    expect(difference(c.danger, c.accent, 'tritanopia')).toBeGreaterThan(CLEARLY_DIFFERENT)
  })
})

describe('custom colors', () => {
  const faint: Colors = { ...DEFAULT_COLORS, textMuted: '#334155', accent: '#1e3a8a' }

  it('a color too faint to read gets a warning that says why, and which way to fix it', () => {
    const w = contrastWarnings(faint)
    expect(Object.keys(w).sort()).toEqual(['accent', 'textMuted'])
    expect(w.textMuted).toMatch(/^Hard to read on the cards: 1\.\d:1 contrast \(4\.5:1 or more reads easily\)\. Try a lighter color\.$/)
    // on a light page, a too-light color needs to be darker
    expect(contrastWarnings({ ...DEFAULT_COLORS, bg: '#ffffff', surface: '#f8fafc', text: '#0f172a', textMuted: '#475569' }).accent).toMatch(/Try a darker color\.$/)
  })

  it('a too-faint color is offered readable versions of itself: just enough, and bolder', () => {
    const colors = { ...DEFAULT_COLORS, accent: '#4f46e5' } // indigo on navy: 2.6:1
    const [readable, bolder] = suggestFixes(colors, 'accent')
    const worst = (hex: string) => Math.min(contrast(hex, colors.bg), contrast(hex, colors.surface))
    expect(worst(readable)).toBeGreaterThanOrEqual(4.5)
    expect(worst(readable)).toBeLessThan(5) // the smallest change that reads, so it stays close
    expect(worst(bolder)).toBeGreaterThanOrEqual(7)
    const hue = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return b > r && b > g } // still blue-violet
    expect(hue(readable) && hue(bolder)).toBe(true)
    // a light page: darker versions
    const light = { ...DEFAULT_COLORS, bg: '#ffffff', surface: '#f8fafc', text: '#0f172a', textMuted: '#475569', accent: '#fcd34d' }
    for (const hex of suggestFixes(light, 'accent')) expect(Math.min(contrast(hex, '#ffffff'), contrast(hex, '#f8fafc'))).toBeGreaterThanOrEqual(4.5)
    expect(suggestFixes(light, 'accent').length).toBeGreaterThan(0)
  })

  it('no suggestions for a color that reads, or for the backgrounds', () => {
    expect(suggestFixes(DEFAULT_COLORS, 'accent')).toEqual([])
    expect(suggestFixes({ ...DEFAULT_COLORS, bg: '#94a3b8' }, 'bg')).toEqual([])
  })

  it('presets: only colors that read, so picking one never brings a warning', () => {
    for (const p of PALETTES) {
      for (const role of ['accent', 'done', 'danger', 'text', 'textMuted', 'squat', 'accessory'] as const) {
        const presets = presetsFor(p.colors, role)
        expect(presets.length, `${p.name} ${role}`).toBeGreaterThanOrEqual(8)
        for (const preset of presets) expect(contrastWarnings({ ...p.colors, [role]: preset.hex })[role], `${p.name} ${role} ${preset.name}`).toBeUndefined()
      }
    }
    // a light page gets the deep colors instead
    const light = { ...DEFAULT_COLORS, bg: '#ffffff', surface: '#f8fafc' }
    expect(presetsFor(light, 'accent').map((p) => p.name)).toContain('Dark blue')
    expect(presetsFor(light, 'accent').map((p) => p.name)).not.toContain('Yellow')
    // backgrounds: dark and light shades, unfiltered
    expect(presetsFor(DEFAULT_COLORS, 'bg').map((p) => p.name)).toEqual(expect.arrayContaining(['Black', 'Navy', 'White']))
  })

  it('lift labels are checked against the cards, where they sit', () => {
    const w = contrastWarnings({ ...DEFAULT_COLORS, bench: '#334155', squat: '#7c3aed' })
    expect(Object.keys(w).sort()).toEqual(['bench', 'squat'])
    expect(w.squat).toMatch(/^Hard to read on the cards: /)
  })

  it('text on a filled button picks black or white when the background color would not read', () => {
    expect(cssVariables({ ...DEFAULT_COLORS, accent: '#1d4ed8' })['--on-accent']).toBe('#ffffff') // dark blue button
    expect(cssVariables({ ...DEFAULT_COLORS, bg: '#ffffff', accent: '#fde047' })['--on-accent']).toBe('#000000') // light page
    expect(cssVariables(DEFAULT_COLORS)['--on-accent']).toBe(DEFAULT_COLORS.bg) // as today
  })

  it('sets every theme variable, the tints worked out from the colors', () => {
    const v = cssVariables({ ...DEFAULT_COLORS, done: '#56b4e9' })
    expect(Object.keys(v)).toEqual(THEME_VARIABLES)
    expect(v['--done-bg']).toBe('rgba(86, 180, 233, 0.12)')
  })
})

describe('the saved setting', () => {
  const custom = { ...DEFAULT_COLORS, done: '#56b4e9' }

  it('reads back what was saved', () => {
    expect(readSettings(JSON.stringify({ palette: 'red-green', custom: null }))).toEqual({ palette: 'red-green', custom: null })
    expect(readSettings(JSON.stringify({ palette: 'custom', custom }))).toEqual({ palette: 'custom', custom })
  })

  it('a custom palette saved before lift labels had colors gets them as they looked then', () => {
    const { squat: _s, bench: _b, deadlift: _d, accessory: _a, ...old } = { ...custom, accent: '#3b82f6' }
    expect(readSettings(JSON.stringify({ palette: 'custom', custom: old })).custom).toEqual({ ...old, squat: '#3b82f6', bench: '#3b82f6', deadlift: '#3b82f6', accessory: DEFAULT_COLORS.textMuted })
  })

  it('anything unexpected means Default', () => {
    for (const raw of [null, '', 'not json', '{"palette":"neon"}', JSON.stringify({ palette: 'custom', custom: { ...custom, done: 'green' } })]) {
      expect(readSettings(raw), String(raw)).toEqual({ palette: 'default', custom: null })
    }
  })

  it('Default sets no variables (index.css decides); the others set all of them', () => {
    expect(variablesFor({ palette: 'default', custom: null })).toBeNull()
    expect(Object.keys(variablesFor({ palette: 'high-contrast', custom: null })!)).toEqual(THEME_VARIABLES)
    expect(variablesFor({ palette: 'custom', custom })!['--done']).toBe('#56b4e9')
  })
})
