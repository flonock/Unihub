# Uni-Workspace

A focused desktop & web workspace for university studies (Aerospace Engineering / MAPLER curriculum), combining curriculum planning, exam deadline tracking, study-block scheduling, and local lecture file management.

## Features
- **MasterPlan (MAPLER):** Container-based credit tracking (`Wahlpflichtmodule`, `Spezialisierungsrichtung I & II`, `Ergänzung`, `Fachaffine SQ`), conflict detection, semester mapping, and one-click local semester/lecture folder creation. Persisted directly in `workspace_data.json` (with automatic one-time migration from `localStorage`).
- **Dashboard:** Exam period timeline bar, semester readiness summary, urgent exam alerts, and upcoming exam CRUD with per-lecture confidence sliders.
- **Exam Planner:** Month calendar displaying exams and manual study blocks with add/edit/clone/delete controls.
- **Lecture Browser (`LectureNexus`):** Local folder/file explorer, inline PDF preview, Xournal++ (`.xopp` with automatic `template.xopp` cloning) and native `xdg-open` launching, per-lecture confidence `%`, Markdown scratchpad notes, linked exams, and lecture metadata (credits, grade, category, container, professor).
- **Hardened Local Backend:** All filesystem endpoints enforce `path.relative()` boundary containment, root-deletion guards, direct `spawn` (no shell interpolation), and atomic JSON writes with rolling `.bak` backups.

## Getting Started
```bash
# Install dependencies
npm install

# Development server
npm run dev

# Production build & start
npm run build
npm run start

# Desktop app (Electron + production Next.js server)
./launch.sh
```

## Verification
```bash
npx tsc --noEmit
npm run lint
npm run build
```

## Project Structure
```text
uni-workspace/
├─ electron-main.js
├─ launch.sh
├─ settings.json
├─ package.json
└─ src/
   ├─ lib/
   │  └─ workspace-fs.ts          # Settings, path boundary validation, atomic JSON writes
   ├─ types/
   │  └─ index.ts                 # WorkspaceData, MasterPlanState, WorkspaceUIContext
   ├─ app/
   │  ├─ layout.tsx
   │  ├─ globals.css
   │  ├─ manifest.ts
   │  ├─ page.tsx                 # Main workspace shell & Overview view
   │  └─ api/
   │     ├─ data/route.ts         # Atomic workspace_data.json persistence + .bak backup
   │     ├─ settings/route.ts     # Validated atomic settings.json persistence
   │     ├─ files/route.ts        # Safe directory listing
   │     ├─ folder/route.ts       # Safe mkdir / rmdir with root & traversal guards
   │     ├─ open/route.ts         # Shell-free xournalpp / xdg-open launcher
   │     └─ serve-file/route.ts   # Safe inline PDF / file streaming
   └─ components/
      ├─ layout/Sidebar.tsx
      ├─ dashboard/Dashboard.tsx
      ├─ planner/Planner.tsx
      ├─ master-plan/
      │  ├─ MasterPlan.tsx
      │  └─ catalog.json
      ├─ lecture/LectureNexus.tsx
      └─ shared/
         ├─ Icons.tsx
         └─ Modal.tsx
```
