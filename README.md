# InHabituate (phone app)

A grade-based habit tracker built from the *2026 - Habits Tracker* spreadsheet.
It runs as a home-screen web app: it gets its own icon, opens full-screen,
works offline, and keeps all of your data **on your phone** (no account, no server).

## What's in it

Five tabs along the bottom:

- **Today**: one card with today's grade, your year grade and the last 7 days, then a single brief
  (last week's recap, this week's focus area, the coach's tip; tap a line to open it) and the checklists.
  Bonus habits, this week, month and quarter fold away; the "···" menu skips the day, groups habits
  by time or area, and shares your week. Checked habits slide away; "Done" lists let you undo.
- **Daily / Weekly / Monthly**: pick any day, week or month from the strip, see its grade and check
  habits off. Each habit shows its grade for the year; tap that for the habit's page. The grid
  button switches to the spreadsheet-style view.
- **Habit page**: grade, current and best streak, a tappable calendar to fix past days, and a by-month chart.
- **Settings**: name, theme, life areas, focus area, import, and **Backup / Restore / Start Over**.
- **Schedules**: daily habits can be due on chosen weekdays only; weekly habits can be "N times a week".
- **Pause** a habit to stop it counting without losing its history; **Undo** after deleting.
- **Swipe** a habit left for Not today (and Didn't come up), right for stats; **hold** it to edit or delete;
  **drag to reorder** (Settings → Reorder habits).
- **How you showed up**: turn on "Rate how it went" for a habit and rate each check-off 1–7. Its "Showed up"
  score is on the habit's page and per area in Year in review; the coach notices when ratings stay low.
  Settings → Advanced → Grading → "Ratings count toward grades" makes a rating partial credit
  (1 = half done, 4 = three-quarters, 7 = fully done).
- The habit sheet shows the basics; everything else is under **More options**. Settings keeps grading,
  the AI coach, reminders and spreadsheet export under **Advanced**.
- **Notes** on any day, a **Year in review** page, an optional **app-icon badge** with habits left today,
  **backup reminders**, and **Export to spreadsheet** (an .xlsx with Daily/Weekly/Monthly tabs like the original sheet).
- **Coach**: daily tips, "don't miss twice", a Monday recap with a weekly focus habit, easier-schedule
  suggestions for habits that keep slipping, a "why it matters" note per habit, confetti and achievements.
- **Routines** (Morning / Afternoon / Evening), **amounts** ("8 glasses", "20 min" with a timer) and
  **habit stacking** ("after coffee, journal" — finishing one offers the next).
- A GitHub-style **year heatmap**, a **Share my week** picture, **accent colours** and alternate **Home Screen icons**.
- Optional **AI coach**: a weekly letter written by Claude, using your own Anthropic API key (off by default).
- **Quarterly** habits (Monthly → Quarterly), and **counts for any frequency** ("2 times a week").
- **Import habits from a list** (Settings): paste numbered areas with "Daily: / Weekly: / Monthly: / Quarterly:"
  lines; amounts, write-ups, Day One and "when it comes up" habits are spotted from the wording.
- **Life areas** with an emoji and a description; group Today **by time or by area**, with a grade per area
  here and in Year in review, plus a **weekly focus area** that rotates through them.
- **Core and bonus** habits: only core habits decide the grade; bonus ones earn extra credit.
- **Write-in** habits save an answer with the check-off ("What did I learn?"), listed on the habit's page,
  and can start a **Day One** journal entry.
- **Not today** counts a habit as missed now; **Didn't come up** (for situational habits like "own a mistake
  when one occurs") takes it out of the grade for that day.
- Grades skip the day/week/month still in progress until you finish it, so they don't drop early.

Weeks run Monday to Sunday and are numbered like the international (ISO) calendar, so a week that
spans New Year belongs to one year (for example, Jan 1–3, 2027 are in week 53 of 2026).

Grades use the spreadsheet's scale (≥97% A+, >93% A, … <60% F). A habit's grade counts
only the days (weeks, months) since the habit was added, and the year picker keeps each year separate.

The first time the app opens (and after Start over) a short welcome asks your name, then lets you
paste a list of habits, pick from ideas in a few life areas, or start empty, and ends with three quick
tips. Settings → Show welcome again brings it back.

## Your data

Everything is stored in the browser storage of the installed app on your phone.
Use **Settings → Download Backup** every so often and save the file to iCloud Drive / Google Drive / Files.
**Restore From Backup** loads it back (for example on a new phone).

The only time anything leaves the phone is if you turn on the AI coach and tap "Write this week's
letter": a summary of your stats (Settings shows exactly what) goes to Anthropic's API with your key.
The key is stored on the phone only and is never included in backups.

## Put it on your phone

The app must be served from a web address once so your phone can install it.
After that it works offline.

**Option A: GitHub Pages (free; updates automatically)**
1. Push this folder to a GitHub repository (branch `main`).
2. In the repo: Settings → Pages → Source: **GitHub Actions**.
3. The included workflow builds and publishes it to `https://<you>.github.io/<repo>/`.

**Option B: Replit**: import this folder and create a *Static* deployment with build
command `npm run build` and public directory `dist`.

Then on the phone:
- **iPhone (Safari)**: open the address → Share → **Add to Home Screen**.
- **Android (Chrome)**: open the address → ⋮ menu → **Install app** / **Add to Home screen**.

Open it from the home-screen icon from then on. (On iPhone, the home-screen app has its own
storage, separate from Safari, so do your tracking from the icon.)

## Develop

```bash
npm install
npm run dev      # local dev server (open the printed address; add --host to try on your phone over Wi-Fi)
npm run check    # typecheck
npm run build    # production build into dist/
npm run preview  # serve the build
```

Code map:
- `client/src/lib/localApi.ts`: the on-device data store. The screens still request `/api/...`
  as they did with the old server, and this file answers those requests from local storage.
- `client/src/lib/seedHabits.ts`: the starter habits from the spreadsheet.
- `client/public/manifest.webmanifest`, `client/public/sw.js`: home-screen install and offline support.
- `client/src/pages/`: Overview, grids, habit detail and Settings.
