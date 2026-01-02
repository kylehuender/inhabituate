# InHabituate Design Guidelines

## Brand Identity

**Application Name:** InHabituate
**Logo Assets:** 
- Full logo: attached_assets/InHabituate_Logo_1767385478384.png
- Inverted logo (dark mode): attached_assets/InHabituate_Logo_(Inverted)_1767385455689.png
- Icon/Favicon: attached_assets/InHabituate_Icon_1767385969940.png

## Color Scheme

**Primary Palette (Calm + Premium)**

- **Primary Neutral (Charcoal Ink):** #1F2933 - Used for foreground text
- **Background (Warm Fog):** #F6F7F4 - Main background color
- **Primary Accent (Moss Green):** #4F7D6B - Buttons, links, highlights

## Design Approach

**Selected System:** Linear-inspired minimalist productivity UI combined with Notion's data-rich interface patterns

**Rationale:** This is a data-heavy productivity application requiring clear hierarchy, scannable grids, and efficient information display. The design should prioritize usability, quick scanning, and consistent interaction patterns.

## Typography System

**Primary Font:** Inter via Google Fonts CDN
- Regular (400) - Body text
- Medium (500) - Labels, UI elements
- Semibold (600) - Titles, headings

**Secondary Font (Optional):** DM Serif Display or Playfair Display
- Use sparingly for brand quotes, empty states, and onboarding moments

- **Headings:** 
  - Page titles: text-2xl font-semibold
  - Section headers: text-lg font-medium
  - Card titles: text-base font-medium
  
- **Body Text:**
  - Primary: text-sm font-normal
  - Secondary/metadata: text-xs
  
- **Data Display:**
  - Grades (A+, B-, etc.): text-3xl font-bold
  - Percentages: text-xl font-semibold
  - Small stats: text-sm font-medium

## Layout & Spacing System

**Spacing Scale:** Tailwind units of 2, 4, 6, 8, 12, 16 (e.g., p-4, m-8, gap-6)

**Page Structure:**
- Sidebar navigation: Fixed width 240px (w-60)
- Main content area: max-w-7xl mx-auto with px-6 py-8
- Component padding: p-6 for cards, p-4 for smaller containers
- Grid gaps: gap-4 for dense grids, gap-6 for card layouts

**Vertical Rhythm:**
- Section spacing: mb-8 between major sections
- Card spacing: space-y-4 within cards
- Form field spacing: space-y-3

## Core Components

### Navigation
- **Sidebar:** Vertical navigation with icons from Heroicons (outline style)
  - Logo/branding at top
  - Nav items: py-2 px-4, rounded-lg hover states
  - Active state: distinct styling with subtle left border accent
  - Fixed position, full height

### Dashboard Cards
- **Card Container:** Rounded corners (rounded-xl), subtle border, p-6
- **Stat Cards:** 
  - Large grade display at top (centered)
  - Percentage below grade
  - Small label text at bottom
  - Min height for consistency

### Habit Grid System
- **Grid Layout:** 
  - Sticky first column for habit names
  - Horizontal scroll for dates beyond viewport
  - Fixed row height: h-12
  - Cell borders for clear delineation
  - Checkbox size: 20px (w-5 h-5)

- **Grid Headers:**
  - Sticky top row with dates
  - Grade/percentage summary row below dates
  - Right-aligned habit totals column (sticky right)

### Forms & Modals
- **Modal Overlay:** Fixed positioning, centered content
- **Modal Content:** 
  - Max width: max-w-md
  - Rounded: rounded-2xl
  - Padding: p-6
  
- **Form Fields:**
  - Full width inputs with consistent height (h-10)
  - Labels: text-sm font-medium mb-1
  - Input spacing: space-y-4
  - Emoji picker: Grid of selectable emojis (grid-cols-8, gap-2)

### Buttons & Actions
- **Primary Button:** Solid fill, rounded-lg, px-4 py-2, font-medium
- **Secondary Button:** Border style, same sizing
- **Icon Buttons:** Square (w-10 h-10), rounded-lg, centered icon
- **FAB (Floating):** Bottom-right fixed (bottom-6 right-6), circular (w-14 h-14), shadow-lg, + icon

### Status Indicators
- **Grade Badges:** 
  - Pill shape (rounded-full)
  - Padding: px-3 py-1
  - Different visual weights by grade tier (A+ most prominent, F least)
  
- **Progress Indicators:**
  - Linear progress bars for percentages
  - Height: h-2, rounded-full
  - Width based on percentage value

### Lists & Items
- **Habit List Items:**
  - Flex layout: emoji, title, category indicator
  - Height: h-16, hover state
  - Checkbox on left or right depending on context
  - Category indicator: Small vertical bar or dot

## Page-Specific Layouts

### Overview Page
- **Hero Area:** Large centered grade card at top (mb-8)
- **Today's Habits:** 
  - List layout (not grid for this view)
  - Uncompleted habits shown first
  - Completion triggers smooth removal animation
  - "Congrats" message: Centered, text-lg font-medium when all complete

### Daily/Weekly/Monthly Habit Pages
- **Grid Container:** 
  - Full width with horizontal scroll
  - Sticky headers (top and left)
  - Current date/week/month: Highlighted column
  - Habit totals: Sticky right column

### Settings Page
- **Section Layout:** 
  - Vertical stack of setting groups
  - Each group: Card container with heading
  - Form fields within each card
  - Category management: List with add/edit/delete actions

## Interaction Patterns

- **Checkbox Interactions:** Immediate visual feedback on click, no page reload
- **Modal Triggers:** Smooth fade-in (150ms transition)
- **Grid Scrolling:** Smooth horizontal scroll, no snap points
- **Hover States:** Subtle opacity/background changes (no dramatic effects)
- **Loading States:** Skeleton screens for grid data, spinners for actions

## Accessibility & Usability

- High contrast text-to-background ratios throughout
- Focus indicators on all interactive elements (ring-2 ring-offset-2)
- Keyboard navigation for all actions
- Clear labels for all form inputs (always visible, not placeholder-only)
- Adequate touch targets (minimum 44px) for mobile
- ARIA labels for icon-only buttons

## Responsive Behavior

- **Mobile (<768px):**
  - Sidebar collapses to bottom tab bar or hamburger menu
  - Grid view: Show fewer columns, increase horizontal scroll
  - Stack stat cards vertically
  - Full-width modals with bottom sheet style
  
- **Tablet (768px-1024px):**
  - Sidebar remains visible but narrower
  - Grid shows moderate column count
  - Two-column layout for some cards

- **Desktop (>1024px):**
  - Full sidebar navigation
  - Maximum grid columns visible
  - Multi-column layouts for settings

## Authentication Pages

- **Login/Signup:**
  - Centered card on page (max-w-md)
  - Minimal branding at top
  - Form fields stacked vertically
  - Clear error states below inputs
  - "Or" divider if multiple auth methods in future