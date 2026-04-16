# VIGILANT Frontend — AI Agent Contract

**Version:** 1.0.0  
**Effective Date:** April 2026  
**Status:** STRICT — Deviations require explicit approval

---

## 1. Project Overview

VIGILANT is a FAANG-grade real-time fraud detection risk operations console. This document serves as the immutable contract and system prompt for any AI coding assistant working on this codebase.

### Technology Stack

- **Framework:** Next.js 14+ (App Router)
- **Language:** TypeScript (strict mode)
- **Styling:** Tailwind CSS + shadcn/ui + Tremor
- **State Management:** Zustand (global UI state), React Query (server state)
- **Validation:** Zod

---

## 2. Folder Structure

All source code MUST reside under `src/`. The following structure is MANDATORY and MUST be followed exactly.

```
src/
├── app/                              # Next.js App Router pages
│   ├── (admin)/                      # Admin role route group
│   │   ├── page.tsx
│   │   ├── layout.tsx
│   │   └── users/
│   │       └── page.tsx
│   ├── (investigator)/              # Investigator role route group
│   │   ├── page.tsx
│   │   ├── layout.tsx
│   │   ├── cases/
│   │   │   └── page.tsx
│   │   └── queue/
│   │       └── page.tsx
│   ├── (mle)/                       # Machine Learning Engineer role
│   │   ├── page.tsx
│   │   ├── layout.tsx
│   │   ├── models/
│   │   │   └── page.tsx
│   │   └── monitoring/
│   │       └── page.tsx
│   ├── (ops)/                       # Operations role
│   │   ├── page.tsx
│   │   ├── layout.tsx
│   │   └── streams/
│   │       └── page.tsx
│   ├── api/                         # API routes
│   ├── layout.tsx                   # Root layout
│   ├── page.tsx                     # Landing/login
│   └── globals.css                  # Global styles
│
├── components/
│   ├── common/                      # Reusable dumb components
│   │   ├── Navbar.tsx
│   │   ├── Sidebar.tsx
│   │   ├── Loader.tsx
│   │   ├── DataTable.tsx
│   │   └── Badge.tsx
│   ├── admin/                       # Admin-specific components
│   ├── investigator/                # Investigator-specific components
│   ├── mle/                         # MLE-specific components
│   ├── ops/                         # Ops-specific components
│   └── ui/                          # shadcn/ui base components ONLY
│       ├── button.tsx
│       ├── card.tsx
│       ├── input.tsx
│       ├── dialog.tsx
│       ├── dropdown-menu.tsx
│       ├── table.tsx
│       └── ...
│
├── lib/
│   ├── api.ts                       # SINGLE Axios/Fetch wrapper
│   ├── utils.ts                     # Helper utilities
│   └── constants.ts                # App constants
│
├── config/
│   ├── env.ts                       # Zod environment validation
│   └── theme.ts                     # Theme configuration
│
├── store/
│   ├── authStore.ts                 # Auth state (Zustand)
│   ├── roleStore.ts                 # Active role state
│   └── uiStore.ts                   # UI state (sidebar, modals)
│
├── hooks/
│   ├── useAuth.ts
│   ├── useDebounce.ts
│   └── useLocalStorage.ts
│
├── types/
│   ├── user.ts                      # User interfaces
│   ├── case.ts                      # Case interfaces
│   ├── model.ts                     # ML model interfaces
│   └── stream.ts                    # Stream interfaces
│
└── styles/
    └── tokens.css                   # CSS custom properties
```

### Route Group Naming Convention

Route groups MUST use descriptive names: `(admin)`, `(investigator)`, `(mle)`, `(ops)`. Do NOT use generic names like `(dashboard)` or `(protected)`.

---

## 3. TypeScript Rules

### 3.1 Forbidden Patterns

- **NEVER use `any`**. This is non-negotiable. If a type is unknown, use `unknown` and narrow it properly.
- **NEVER use `as` type assertions**. Use proper type narrowing or Zod validation.
- **NEVER use `@ts-ignore` or `// @ts-ignore`**. Fix the type error properly.

### 3.2 API Response Typing

All API responses MUST be typed using interfaces or Zod schemas. Example:

```typescript
// ❌ FORBIDDEN
const data = await fetch('/api/cases');
const items = (data as any).items;

// ✅ REQUIRED
import { z } from 'zod';

const CaseSchema = z.object({
  id: z.string(),
  status: z.enum(['BLOCK', 'ALLOW', 'REVIEW']),
  score: z.number(),
  createdAt: z.string().datetime(),
});

type Case = z.infer<typeof CaseSchema>;

const response = await api.get<Case[]>('/cases');
```

### 3.3 Server Components Default

- **DEFAULT to React Server Components (RSC)**
- **ONLY add `"use client"` at leaf nodes** where interactivity or Zustand is required
- Keep the component tree server-rendered as much as possible

```typescript
// ❌ FORBIDDEN: Client component for static data
'use client';
export default function StaticPage() {
  return <div>Static content</div>;
}

// ✅ CORRECT: Server component
export default async function StaticPage() {
  const data = await fetchData();
  return <div>{data.content}</div>;
}

// Only use client for:
export default function InteractiveChart({ data }: { data: Data[] }) {
  'use client'; // Uses useState or hooks
  const [hovered, setHovered] = useState<string | null>(null);
  return <Chart data={data} onHover={setHovered} />;
}
```

### 3.4 ESLint Configuration

Your code MUST pass the following ESLint rules. Add to `eslint.config.mjs`:

```javascript
{
  rules: {
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/no-unused-vars': 'error',
    'no-console': ['warn', { allow: ['warn', 'error'] }],
  }
}
```

---

## 4. API & Environment Strategy

### 4.1 Single API Wrapper

All HTTP requests MUST route through `src/lib/api.ts`. There are no exceptions.

```typescript
// src/lib/api.ts
import axios from 'axios';
import { env } from '@/config/env';

export const api = axios.create({
  baseURL: env.API_GATEWAY_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);
```

### 4.2 Environment Variable Validation

All environment variables MUST be validated using Zod at startup. Create `src/config/env.ts`:

```typescript
// src/config/env.ts
import { z } from 'zod';

const envSchema = z.object({
  NEXT_PUBLIC_API_GATEWAY_URL: z.string().url(),
  NEXT_PUBLIC_APP_NAME: z.string().default('VIGILANT'),
  NEXT_PUBLIC_ENV: z.enum(['development', 'staging', 'production']).default('development'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:', parsed.error.flatten().fieldErrors);
  throw new Error('Invalid environment configuration');
}

export const env = parsed.data;
```

### 4.3 Forbidden Patterns

- **NEVER hardcode URLs in components** like `fetch('https://api.example.com/...')`
- **NEVER use `process.env.NEXT_PUBLIC_*` directly** in components — always go through `@/config/env`
- **NEVER create separate API files** for different features — use the single `api.ts` wrapper

---

## 5. State Management

### 5.1 Zustand for Global UI State

Use Zustand ONLY for client-side UI state:

```typescript
// src/store/authStore.ts
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface User {
  id: string;
  email: string;
  role: 'admin' | 'investigator' | 'mle' | 'ops';
  name: string;
}

interface AuthState {
  user: User | null;
  token: string | null;
  setAuth: (user: User, token: string) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      setAuth: (user, token) => set({ user, token }),
      logout: () => set({ user: null, token: null }),
    }),
    { name: 'vigilant-auth' }
  )
);
```

### 5.2 Zustand Store Slices

Organize Zustand stores by domain:

```
src/store/
├── authStore.ts      # Authentication state
├── roleStore.ts      # Active role switching
├── uiStore.ts        # Sidebar, modals, theme
├── caseStore.ts      # Active case selection
└── notificationStore.ts
```

### 5.3 Server State — React Query or Server Components

- **For data fetching, prefer Server Components** with `fetch` caching
- **For client-side data (real-time, mutations), use React Query (TanStack Query)**
- **NEVER use `useEffect` for data fetching** — it causes race conditions and memory leaks

```typescript
// ❌ FORBIDDEN
useEffect(() => {
  fetch('/api/cases').then(setData);
}, []);

// ✅ CORRECT: Server Component
async function CasesPage() {
  const cases = await fetch('/api/cases', { cache: 'no-store' });
  return <CaseList cases={cases} />;
}

// ✅ CORRECT: React Query for client interactions
import { useQuery } from '@tanstack/react-query';

function RealTimeMetrics() {
  const { data } = useQuery({
    queryKey: ['metrics'],
    queryFn: () => api.get('/metrics'),
    refetchInterval: 5000,
  });
  return <MetricsDisplay data={data} />;
}
```

---

## 6. Design System & Theming

### 6.1 Brand Identity

**Primary Emotion:** Silent intelligence watching high-risk streams in real-time.  
**Tone:** Minimal. Sharp. High-signal. No noise.

### 6.2 Color Tokens

#### Brand Colors

| Token | Hex | Usage |
|-------|-----|-------|
| `--color-brand-primary` | `#0B1F3A` | Logo, navigation, core UI anchors |
| `--color-brand-accent` | `#5B4BFF` | ML elements, primary buttons, focus rings |
| `--color-brand-highlight` | `#22D3EE` | Live data streams, connecting nodes |

#### Semantic Colors

| Token | Hex | Usage |
|-------|-----|-------|
| `--color-status-success` | `#2ECC71` | `ALLOW` decisions, verified status, healthy metrics |
| `--color-status-warning` | `#F4A261` | `REVIEW` decisions, velocity spikes, shadow deviations |
| `--color-status-error` | `#D7263D` | `BLOCK` decisions, SLA breaches, data drift alerts, DLQ warnings |

### 6.3 Dark Theme (DEFAULT)

Dark theme is the absolute default. Investigators stare at this for 8+ hours daily.

```css
/* Dark Background Layers */
--bg-main: #020617;           /* Almost pure black, highly premium */
--bg-surface: #0F172A;        /* Base slate */
--bg-card: #1E293B;           /* Card surface */
--bg-hover: #334155;          /* Hover state */
--border: #1F2937;
--divider: #374151;

/* Dark Text Hierarchy */
--text-primary: #F8FAFC;
--text-secondary: #9CA3AF;
--text-tertiary: #6B7280;
--text-disabled: #4B5563;

/* Dark Interactive */
--btn-primary-bg: #5B4BFF;
--btn-primary-hover: #7C6CF0;
--btn-secondary-bg: #1E293B;
--btn-secondary-border: #334155;
```

### 6.4 Light Theme (Secondary)

```css
/* Light Background Layers */
--bg-main: #F8FAFC;
--bg-surface: #FFFFFF;
--bg-secondary: #F1F5F9;
--border: #E2E8F0;
--divider: #CBD5E1;

/* Light Text Hierarchy */
--text-primary: #020617;
--text-secondary: #475569;
--text-tertiary: #64748B;
--text-disabled: #94A3B8;
```

### 6.5 Primary Brand Gradient

**USE VERY RARELY** — Never in data tables or charts.

```css
--gradient-brand: linear-gradient(135deg, #0B1F3A 0%, #5B4BFF 100%);
```

Use for:
- Logo mark glow
- Login screen background
- Key CTA on landing page only

### 6.6 Data Visualization Palette

For ML charts, drift histograms, latency graphs:

```typescript
const CHART_COLORS = {
  deepBlue: '#0B1F3A',
  violet: '#5B4BFF',
  cyan: '#22D3EE',
  emerald: '#2ECC71',
  amber: '#F4A261',
  crimson: '#D7263D',
};
```

---

## 7. Typography

- **UI Text:** Inter — Clean, readable, professional
- **Code/IDs/Logs:** JetBrains Mono — Technical data, correlation IDs, log files

```css
font-family: 'Inter', system-ui, sans-serif;
font-family: 'JetBrains Mono', monospace;
```

---

## 8. shadcn/ui Usage

### 8.1 Component Storage

All shadcn/ui base components MUST reside in `src/components/ui/`.

```typescript
// Import example
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
```

### 8.2 Customization

- **NEVER modify base shadcn/ui components directly**
- Create wrapper components in `src/components/common/` or feature directories
- Apply VIGILANT tokens through Tailwind classes

```typescript
// src/components/common/Button.tsx
import { Button as ShadcnButton, ButtonProps } from '@/components/ui/button';

export function Button({ className, ...props }: ButtonProps) {
  return (
    <ShadcnButton
      className="bg-[#5B4BFF] hover:bg-[#7C6CF0] text-white font-inter"
      {...props}
    />
  );
}
```

---

## 9. Tremor Usage

Tremor is designated for ML metrics and statistical dashboards.

- Use Tremor for: PR-AUC curves, drift histograms, latency graphs, model performance
- Wrap Tremor components in dark theme containers

```typescript
import { AreaChart } from '@tremor/react';

<AreaChart
  className="h-72 bg-[#1E293B] rounded-lg p-4"
  data={modelMetrics}
  index="timestamp"
  categories={['precision', 'recall']}
  colors={['violet', 'cyan']}
/>
```

---

## 10. Component Architecture

### 10.1 Dumb vs Smart Components

| Type | Location | Characteristics |
|------|----------|-----------------|
| Dumb (Presentational) | `components/common/` | No hooks, no state, receives props |
| Smart (Container) | `components/{role}/` | Has hooks, manages state, calls API |
| Page | `app/{role}/` | Fetches data, composes components |

### 10.2 File Naming

- **Components:** PascalCase (`CaseCard.tsx`)
- **Hooks:** camelCase with `use` prefix (`useCaseSearch.ts`)
- **Utilities:** camelCase (`formatDate.ts`)
- **Constants:** PascalCase (`ApiEndpoints.ts`)
- **Types/Interfaces:** PascalCase (`CaseType.ts`)

---

## 11. Code Style

- **Tailwind classes:** Sort by standard convention (layout → spacing → visual → state → responsive)
- **No inline styles** — Use Tailwind exclusively
- **No custom CSS files** except `globals.css` for @layer rules
- **Comments:** None — Code must be self-documenting
- **Console:** Use `console.warn` and `console.error` only; no `console.log` in production

---

## 12. Absolute Rules Summary

| Rule | Enforcement |
|------|-------------|
| No `any` type | ESLint: `@typescript-eslint/no-explicit-any: error` |
| No hardcoded URLs | Code review |
| No direct `process.env` access | Code review |
| No `useEffect` for data | Code review |
| Server Components by default | Code review |
| All API responses typed | Code review |
| Zod validation for env | Runtime check |
| Color tokens from design system | Code review |

---

## 13. Logo Assets

Logo files are located in the project root:
- `public/logo-main.svg` — Main logo
- `public/logo-icon.svg` — Icon variant
- `public/logo-dark.svg` — Dark mode logo
- `public/logo-light.svg` — Light mode logo

Use `next/image` with the appropriate logo variant based on theme.

---

**This document is final. Adhere without deviation.**

*VIGILANT — Deep Navy Anchor. Signal Violet Intelligence. Cyber Cyan Data Flow.*