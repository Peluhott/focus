import { Link } from 'react-router-dom'
import { useForcedLightTheme } from '../lib/theme'

const CONTACT = 'javiersedanomarin@gmail.com'
const UPDATED = 'December 8, 2026'

function Mail() {
  return <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
}

/**
 * The privacy policy: a public, static page (no API call, so it shows even
 * while the server sleeps), light like the landing page. Keep it true to
 * what the app does: reminder emails aren't mentioned while they're off.
 */
export default function Privacy() {
  useForcedLightTheme()
  return (
    <main className="privacy" data-screen-label="Privacy policy">
      <div className="privacy-head">
        <Link to="/login" className="privacy-mark">
          Focus
        </Link>
        <Link to="/login">Back to Focus</Link>
      </div>

      <h1>Privacy Policy</h1>
      <p className="privacy-updated">Last updated {UPDATED}</p>

      <h2>Who we are</h2>
      <p>
        Focus is a planning app for goals, projects and to-dos, run by sedanodev ("we"). This policy explains what we
        collect when you use the Focus website and app, why, who else handles it, and what you can do about it.
      </p>
      <p>
        The short version: we collect what you need to use Focus, we don't sell it, we don't show ads, and we don't
        use analytics or tracking tools.
      </p>

      <h2>Information we collect</h2>
      <p>
        <strong>Account details.</strong> Your email address, display name and password. We store your password only
        as a one-way hash, so we can't read it. If you sign in with Google, we get your Google account ID and email
        address from Google; we don't get your Google password or access to your Google data.
      </p>
      <p>
        <strong>What you put in Focus.</strong> Your workspaces, goals, sub-goals, projects, tasks, to-dos, notes,
        check-offs, and the dates, repeats and links you set on them.
      </p>
      <p>
        <strong>Files you upload.</strong> Files you attach to projects.
      </p>
      <p>
        <strong>Settings.</strong> Your time zone (read from your browser), theme, goal limit, timer length and
        whether AI is on in each workspace.
      </p>
      <p>
        <strong>Feedback you send.</strong> Your message, an optional screenshot, your email if you allow us to
        contact you, the page you were on, the app version and your browser type.
      </p>
      <p>
        <strong>Records the app keeps to run.</strong> How much AI each account uses (amounts of text processed and
        cost, not the text itself), and when you agreed to turn AI on in a workspace.
      </p>
      <p>
        <strong>Technical data.</strong> Our hosting providers keep standard server logs, which include IP
        addresses, browser type and the pages requested.
      </p>

      <h2>How we use it</h2>
      <p>We use your information only to run Focus for you:</p>
      <ul>
        <li>Sign you in and keep your account secure, including limiting repeated login attempts</li>
        <li>Store, show and search your goals, projects, to-dos, notes and files</li>
        <li>Run the AI features in workspaces where they're on</li>
        <li>Keep AI costs within limits per account</li>
        <li>Read and reply to feedback you send</li>
        <li>Fix bugs and keep the service working</li>
      </ul>
      <p>
        We don't sell your information, use it for advertising, or build profiles about you. We don't use your
        content to train AI models.
      </p>

      <h2>AI features</h2>
      <p>
        Focus's AI features run on Google Gemini. They're on in the Personal workspace a new account starts with, and
        off in every other workspace until you agree to turn them on. You can turn them off in any workspace at any
        time in Settings.
      </p>
      <p>When AI is on in a workspace, we send Google the text needed for each feature:</p>
      <ul>
        <li>
          <strong>Goal check:</strong> the title of a to-do and the goals in that workspace, to suggest which goal it
          fits
        </li>
        <li>
          <strong>Goal suggestions:</strong> your goals and to-dos in that workspace, to suggest new goals
        </li>
        <li>
          <strong>Help me start:</strong> the to-do you asked about, to suggest a first step
        </li>
      </ul>
      <p>
        <strong>Turn into goals &amp; to-dos</strong> sends the text of that one note to Gemini, only when you press
        the button.
      </p>
      <p>
        We send only your content, not your name or email. We use Gemini's paid API, under which Google doesn't use
        what we send to improve its products. Google may keep it for a limited time to detect abuse. AI suggestions
        can be wrong; nothing they suggest is saved until you accept it.
      </p>

      <h2>Who we share it with</h2>
      <p>
        We share information only with the companies that run parts of Focus for us, and only what each needs. They
        may use it only to provide their service to us.
      </p>
      <div className="privacy-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Provider</th>
              <th>What they do</th>
              <th>What they receive</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Neon</td>
              <td>Database hosting</td>
              <td>Everything stored in your account</td>
            </tr>
            <tr>
              <td>Render</td>
              <td>Runs the Focus server</td>
              <td>Requests to the app and server logs</td>
            </tr>
            <tr>
              <td>Vercel</td>
              <td>Hosts the Focus website</td>
              <td>Website requests and logs</td>
            </tr>
            <tr>
              <td>Cloudinary</td>
              <td>File storage</td>
              <td>Project files and feedback screenshots</td>
            </tr>
            <tr>
              <td>Google (Gemini)</td>
              <td>AI features</td>
              <td>The text described in AI features</td>
            </tr>
            <tr>
              <td>Google (Sign-in)</td>
              <td>Sign in with Google</td>
              <td>Confirms who you are when you use it</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        We may also share information if the law requires it, to protect people's safety, or as part of a sale or
        merger of Focus. If Focus changes hands, this policy keeps applying to the information collected under it.
      </p>

      <h2>Cookies and browser storage</h2>
      <p>
        Focus uses one cookie, <code>focus-session</code>, to keep you signed in. It lasts up to 30 days and is
        removed when you sign out. Signing in with Google sets short-lived cookies for that sign-in only.
      </p>
      <p>Focus also saves your theme (light or dark) in your browser so the page doesn't flash when it loads.</p>
      <p>
        We don't use analytics, advertising or tracking cookies, and we don't let other companies track you on Focus.
      </p>

      <h2>How long we keep it</h2>
      <div className="privacy-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Information</th>
              <th>How long</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Account, content and files</td>
              <td>Until you delete them or your account</td>
            </tr>
            <tr>
              <td>Deleted items</td>
              <td>Gone for good about 10 seconds after you delete them, once the Undo option closes</td>
            </tr>
            <tr>
              <td>Deleted workspaces</td>
              <td>Deleted right away with their content; their files are removed from storage shortly after</td>
            </tr>
            <tr>
              <td>Feedback</td>
              <td>Until you delete your account</td>
            </tr>
            <tr>
              <td>Records of AI consent</td>
              <td>As long as you have an account, to show you agreed</td>
            </tr>
            <tr>
              <td>AI usage and cost records</td>
              <td>Kept for spending limits and accounting; no longer linked to you once you delete your account</td>
            </tr>
            <tr>
              <td>Server logs</td>
              <td>As long as our hosting providers keep them, usually 30 days or less</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        When you delete your account, your account and everything in it are deleted right away, and your files are
        removed from storage shortly after. Backups held by our database provider expire on their own schedule.
      </p>

      <h2>Your choices and rights</h2>
      <p>You can do most of this yourself in Focus:</p>
      <ul>
        <li>
          <strong>See and change</strong> your account details and settings in Settings, and edit or delete any of
          your content
        </li>
        <li>
          <strong>Download</strong> a copy of your data from Settings → Data
        </li>
        <li>
          <strong>Delete</strong> your account and everything in it from Settings → Delete account
        </li>
        <li>
          <strong>Turn off</strong> AI in any workspace
        </li>
      </ul>
      <p>
        For anything else, or if you can't do it in the app, email <Mail />. Depending on where you live, you may have
        more rights, such as objecting to how we use your information, or complaining to your local data protection
        authority. We'll reply within 30 days and won't treat you differently for using these rights.
      </p>

      <h2>Security</h2>
      <p>
        Focus uses encrypted connections (HTTPS), stores passwords only as hashes, limits repeated login attempts, and
        keeps each account's data separate. No system is perfectly secure. If a breach affects your information, we'll
        tell you as the law requires.
      </p>

      <h2>Children</h2>
      <p>
        Focus isn't meant for anyone under 13. We don't knowingly collect information from children under 13. If you
        think a child has made an account, email <Mail /> and we'll delete it.
      </p>

      <h2>Where your data is stored</h2>
      <p>
        Focus and its providers are based in the United States, and your information is stored and processed there. If
        you use Focus from elsewhere, your information is transferred to the United States.
      </p>

      <h2>Changes to this policy</h2>
      <p>
        We'll update the date at the top when this policy changes. For significant changes, we'll tell you in the app
        before they take effect.
      </p>

      <h2>Contact</h2>
      <p>
        Questions or requests about your privacy: <Mail />
      </p>
      <p>sedanodev</p>
    </main>
  )
}
