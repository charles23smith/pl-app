import { templateCopyUrl } from './onboarding'
import './onboarding.css'

// Set at build time (docs/deploy.md). Unset in dev unless client/.env.local has it.
const TEMPLATE_URL = templateCopyUrl(import.meta.env.VITE_TEMPLATE_SHEET_URL)

// A link to copy the template sheet (#81), and how to fill it in. Shown where a new user gets stuck:
// no program yet, or a sheet the importer can't read. Nothing when no template is set.
export function TemplateHelp({ lead }: { lead: string }) {
  if (!TEMPLATE_URL) return null
  return (
    <div className="template-help">
      <p>
        {lead}{' '}
        {/* A new tab: Google's copy page, then the user's own sheet, open outside the app. */}
        <a className="text-link" href={TEMPLATE_URL} target="_blank" rel="noopener noreferrer">
          Make a copy of the template
        </a>
      </p>
      <details>
        <summary>How to fill it in</summary>
        <ul>
          <li>Each tab is one training block. Weeks sit side by side: a “Week 1” heading, then Prescribed, Weight, RPE and Notes.</li>
          <li>Under a week, each day starts with its weekday (“Monday”), then one row per exercise. Write “Rest” under a day to make it a rest day.</li>
          <li>
            Prescribed is sets × reps @ RPE: <code>3x5@8</code>, a range like <code>3x8@7-8</code>, or a backdown from the top
            set like <code>3x5@-10%</code>.
          </li>
          <li>Leave Weight, RPE and Notes empty: the app fills them in as you log.</li>
        </ul>
      </details>
    </div>
  )
}
