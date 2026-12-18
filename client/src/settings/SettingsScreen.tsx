import { type CSSProperties, type ReactNode, useId, useState } from 'react'
import {
  type ColorRole,
  type Colors,
  type ColorSettings,
  colorsFor,
  contrastWarnings,
  cssVariables,
  DEFAULT_SETTINGS,
  isHexColor,
  LIFT_ROLES,
  type PaletteId,
  PALETTES,
  type Preset,
  presetsFor,
  readableOn,
  type RoleInfo,
  SCREEN_ROLES,
  suggestFixes,
} from './palettes'
import { applyColorSettings, loadColorSettings, saveColorSettings } from './theme'
import './settings.css'

// Settings (#79): the app's colors. A palette to pick (colorblind-safe ones included), or a color for each
// part of the screen. Every change applies at once and is remembered on this device.
export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const [settings, setSettings] = useState(loadColorSettings)
  const [openRole, setOpenRole] = useState<ColorRole | null>(null) // the color whose picker is open
  const colors = colorsFor(settings)
  const warnings = contrastWarnings(colors)

  function update(next: ColorSettings) {
    setSettings(next)
    applyColorSettings(next)
    saveColorSettings(next)
  }

  // Picking a color starts from what's on screen now, so tweaking a palette keeps the rest of it.
  const setColor = (role: ColorRole, value: string) => update({ palette: 'custom', custom: { ...colors, [role]: value } })
  const choose = (palette: PaletteId) =>
    update(palette === 'custom' ? { palette, custom: settings.custom ?? colors } : { palette, custom: settings.custom })

  const row = ({ role, label, describes }: RoleInfo<ColorRole>, sample?: ReactNode) => (
    <ColorRow
      key={role}
      label={label}
      describes={describes}
      value={colors[role]}
      warning={warnings[role]}
      suggestions={suggestFixes(colors, role)}
      presets={presetsFor(colors, role)}
      open={openRole === role}
      onToggle={() => setOpenRole(openRole === role ? null : role)}
      onChange={(v) => setColor(role, v)}
      sample={sample}
    />
  )

  return (
    <main className="settings">
      <button type="button" className="link-button settings__back" onClick={onBack}>
        ‹ Today
      </button>
      <h1>Settings</h1>

      <section aria-labelledby="settings-colors">
        <h2 id="settings-colors">Colors</h2>
        <p className="settings__muted">Changes apply at once and are remembered on this device.</p>

        <fieldset className="palettes">
          <legend className="visually-hidden">Color palette</legend>
          {PALETTES.map((p) => (
            <PaletteOption
              key={p.id}
              id={p.id}
              name={p.name}
              description={p.description}
              colors={p.colors}
              border={p.border}
              checked={settings.palette === p.id}
              onChoose={choose}
            />
          ))}
          <PaletteOption
            id="custom"
            name="Custom"
            description={settings.custom ? 'Your own colors, below.' : 'Pick your own colors below.'}
            colors={settings.custom ?? colors}
            checked={settings.palette === 'custom'}
            onChoose={choose}
          />
        </fieldset>
      </section>

      <section aria-labelledby="settings-custom">
        <h2 id="settings-custom">Custom colors</h2>
        <p className="settings__muted">Tap a color to change it. Changing one switches to Custom.</p>
        <ul className="color-rows">{SCREEN_ROLES.map((info) => row(info))}</ul>

        <h3 className="settings__group">Lift labels</h3>
        <p className="settings__muted">The label at the top of each exercise card.</p>
        <ul className="color-rows">{LIFT_ROLES.map((info) => row(info, <span className={`chip chip--${info.role}`}>{info.role}</span>))}</ul>
        <button
          type="button"
          className="link-button settings__reset"
          disabled={settings.palette === 'default' && settings.custom === null}
          onClick={() => update(DEFAULT_SETTINGS)}
        >
          Reset to default
        </button>
      </section>
    </main>
  )
}

// One palette to pick: a radio button, its name, and a small preview drawn in its own colors (the preview
// sets the palette's variables on itself, so everything inside uses them).
function PaletteOption({
  id,
  name,
  description,
  colors,
  border,
  checked,
  onChoose,
}: {
  id: PaletteId
  name: string
  description: string
  colors: Colors
  border?: string
  checked: boolean
  onChoose: (id: PaletteId) => void
}) {
  const descriptionId = useId()
  return (
    <label className="palette">
      <input type="radio" name="palette" value={id} checked={checked} aria-describedby={descriptionId} onChange={() => onChoose(id)} />
      <span className="palette__text">
        <span className="palette__name">{name}</span>
        <span id={descriptionId} className="palette__description">
          {description}
        </span>
      </span>
      <span className="palette__preview" style={cssVariables(colors, border) as CSSProperties} aria-hidden="true">
        <span className="preview__row preview__row--done">
          <span className="preview__circle">✓</span>Done
        </span>
        <span className="preview__row">
          <span className="preview__circle preview__circle--partly">2/3</span>
          <span className="preview__link">Partly</span>
        </span>
        <span className="preview__error">Couldn’t save</span>
        <span className="preview__button">Save</span>
      </span>
    </label>
  )
}

// One custom color. The whole row is a button that opens its picker: presets that read, then any color
// (the browser's color picker, or a hex code). A color with a warning offers readable versions of itself.
function ColorRow({
  label,
  describes,
  value,
  warning,
  suggestions,
  presets,
  open,
  onToggle,
  onChange,
  sample,
}: {
  label: string
  describes: string
  value: string
  warning: string | undefined
  suggestions: string[]
  presets: Preset[]
  open: boolean
  onToggle: () => void
  onChange: (value: string) => void
  sample?: ReactNode // the thing it colors, as it looks (the lift labels)
}) {
  const panelId = useId()
  const warningId = useId()
  const presetsId = useId()
  const anyId = useId()
  const hexId = useId()
  return (
    <li className="color-row">
      <button
        type="button"
        className="color-row__toggle"
        aria-expanded={open}
        aria-controls={panelId}
        aria-describedby={warning ? warningId : undefined}
        onClick={onToggle}
      >
        <span className="color-row__swatch" style={{ background: value }} aria-hidden="true" />
        <span className="color-row__text">
          <span className="color-row__heading">
            <span className="color-row__label">{label}</span>
            {/* the card's own label (.chip, today.css: loaded with the app) */}
            {sample && <span aria-hidden="true">{sample}</span>}
          </span>
          <span className="color-row__hint">{describes}</span>
        </span>
        <span className="color-row__change" aria-hidden="true">
          {open ? 'Close' : 'Change'}
          <span className="color-row__chevron">›</span>
        </span>
      </button>

      {/* Said in words, not only by color, like every status in the app */}
      {warning && (
        <div className="color-row__warning">
          <p id={warningId}>⚠ {warning}</p>
          {suggestions.length > 0 && (
            <div className="color-row__fixes">
              {suggestions.map((hex, i) => (
                <button key={hex} type="button" className="fix" aria-label={`Use ${i === 0 ? 'a readable' : 'a bolder'} version, ${hex}`} onClick={() => onChange(hex)}>
                  <span className="fix__swatch" style={{ background: hex }} aria-hidden="true" />
                  {i === 0 ? 'Readable' : 'Bolder'}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {open && (
        <div id={panelId} className="color-row__panel">
          <p id={presetsId} className="color-row__panel-title">
            Presets
          </p>
          <ul className="swatches" aria-labelledby={presetsId}>
            {presets.map((preset) => {
              const picked = preset.hex === value.toLowerCase()
              return (
                <li key={preset.hex}>
                  <button
                    type="button"
                    className="swatch"
                    style={{ background: preset.hex, color: readableOn(preset.hex) }}
                    aria-label={preset.name}
                    aria-pressed={picked}
                    title={preset.name}
                    onClick={() => onChange(preset.hex)}
                  >
                    {picked && '✓'}
                  </button>
                </li>
              )
            })}
          </ul>
          <div className="color-row__any">
            <input id={anyId} className="color-row__wheel" type="color" value={value} onChange={(e) => onChange(e.target.value)} />
            <label htmlFor={anyId} className="color-row__any-label">
              Any color…
            </label>
            <label htmlFor={hexId} className="visually-hidden">
              {label}: hex code
            </label>
            <HexInput id={hexId} value={value} onChange={onChange} />
          </div>
        </div>
      )}
    </li>
  )
}

// A hex code box ("#38bdf8", or without the #): applies as soon as it's a whole color, and follows the
// color when it's changed some other way.
function HexInput({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  const [draft, setDraft] = useState(value)
  const [shown, setShown] = useState(value)
  if (value !== shown) {
    setShown(value)
    setDraft(value)
  }
  return (
    <input
      id={id}
      className="color-row__hex"
      type="text"
      inputMode="text"
      autoCapitalize="off"
      autoComplete="off"
      spellCheck={false}
      maxLength={7}
      value={draft}
      onChange={(e) => {
        const typed = e.target.value.trim()
        setDraft(typed)
        const hex = (typed.startsWith('#') ? typed : `#${typed}`).toLowerCase()
        if (isHexColor(hex)) onChange(hex)
      }}
    />
  )
}
