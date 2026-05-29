# ShiftCraft 🗓️

A minimal, production-ready shift scheduling app built for F&B and retail shift-based teams.

![ShiftCraft](https://img.shields.io/badge/version-2.0.0-6C63FF?style=flat-square) ![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react) ![Vite](https://img.shields.io/badge/Vite-5-646CFF?style=flat-square&logo=vite) ![Vercel](https://img.shields.io/badge/Deployed-Vercel-000?style=flat-square&logo=vercel)

---

## Features

- **Weekly Schedule Grid** — visual staff × day grid with inline shift management
- **Drag & Drop** — drag any shift to copy it to another staff member or day
- **Color-coded Shift Templates** — named shifts (Morning, Afternoon, Evening) with custom colors
- **Staff Profiles** — name, role, avatar color, and hourly rate per staff member
- **Conflict Detection** — warns when shifts overlap on the same day for the same staff
- **Coverage Warnings** — red dot on days where minimum role headcount isn't met
- **Shift Swaps** — request, approve, or reject shift swaps between staff
- **Open Shifts** — post uncovered slots and assign available staff
- **Labor Cost Tracking** — weekly and daily cost breakdown by staff, with bar charts
- **Auto-save** — all changes persist to localStorage automatically

---

## Tech Stack

| Layer | Tech |
|---|---|
| Framework | React 18 |
| Bundler | Vite |
| Styling | Inline styles (zero CSS deps) |
| Persistence | localStorage (auto-save) |
| Deployment | Vercel |

---

## Getting Started

### Prerequisites
- Node.js 18+
- npm or yarn

### Install & Run

```bash
git clone https://github.com/YOUR_USERNAME/shiftcraft.git
cd shiftcraft
npm install
npm run dev
```

App runs at `http://localhost:5173`

### Build for Production

```bash
npm run build
npm run preview
```

---

## Project Structure

```
shiftcraft/
├── src/
│   ├── ShiftCraft.jsx     # Main app (all components)
│   ├── App.jsx            # Root wrapper
│   ├── main.jsx           # Entry point
│   └── index.css          # Base reset
├── public/
├── index.html
├── vite.config.js
└── package.json
```

---

## Roadmap

| Phase | Feature | Status |
|---|---|---|
| P1 | Schedule grid, drag & drop, shift templates | ✅ Done |
| P1 | Staff profiles, conflict detection, coverage warnings | ✅ Done |
| P1 | Shift swaps, open shifts, labor cost tracking | ✅ Done |
| P1 | localStorage auto-save | ✅ Done |
| P2 | Supabase backend (multi-user, real-time) | 🔜 Planned |
| P2 | Copy entire week / duplicate row | 🔜 Planned |
| P2 | Staff availability input | 🔜 Planned |
| P3 | Publish schedule via WhatsApp / email | 🔜 Planned |
| P3 | Multi-outlet support | 🔜 Planned |
| P4 | Mobile-optimized view | 🔜 Planned |
| P4 | Export to PDF / Excel | 🔜 Planned |

---

## Deployment

### Vercel (recommended)

```bash
npm i -g vercel
vercel
```

Or connect your GitHub repo at [vercel.com](https://vercel.com) — auto-deploys on every push to `main`.

### Manual

```bash
npm run build
# Upload /dist to any static host (Netlify, Cloudflare Pages, S3)
```

---

## License

MIT — free to use and modify.

---

Built with ❤️ for shift-based teams.
