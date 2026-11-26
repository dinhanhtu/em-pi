---
name: ws-ui-review
description: Review a web page screenshot for UI/UX layout, accessibility, and design consistency
---

# UI/UX Review

Reviews a web page's UI/UX by taking a screenshot and analyzing layout, accessibility, and design consistency.

## Usage
```
/ui-review <url>
/ui-review http://localhost:3300/taskboard
/ui-review https://staging.example.com --viewport mobile
```

## Parameters
- `url` (required) — Full URL to review (must include http:// or https://)
- `--viewport` (optional) — `desktop` (default, 1920x1080), `tablet` (1024x768), or `mobile` (390x844)

## Instructions

### 1. Browser Selection
Try browsers in this order until one succeeds:
1. **Playwright** — `mcp__playwright__puppeteer_navigate`, `mcp__playwright__puppeteer_screenshot`
2. **Chrome** — `mcp__browser__puppeteer_navigate`, `mcp__browser__puppeteer_screenshot`
3. **Edge** — `mcp__browser-edge__puppeteer_navigate`, `mcp__browser-edge__puppeteer_screenshot`

Use ToolSearch to check which browser MCP servers are available before attempting.

### 2. Navigate and Capture
1. Set viewport size based on `--viewport` flag (default: 1920x1080)
2. Navigate to the URL
3. Wait 2-3 seconds for page load (use `browser_wait_for` if available, else inline delay)
4. Take full-page screenshot

### 3. Analyze Screenshot
Review the screenshot for:

**Layout & Spacing**
- Overflow/clipping issues
- Alignment consistency
- Whitespace balance
- Grid/column layout integrity

**Typography**
- Text size hierarchy (headings vs body)
- Line height and readability
- Font weight usage
- Truncation issues

**Accessibility**
- Color contrast (text on background)
- Touch target sizes (min 44x44px for buttons)
- Form label visibility
- Focus indicators

**Visual Hierarchy**
- Primary action prominence
- Information density
- Visual weight distribution
- Consistency with design system (if Radix/Tailwind tokens visible)

**Responsive Design**
- Mobile viewport issues (if `--viewport mobile`)
- Horizontal scroll on small screens
- Touch-friendly spacing

### 4. Return Structured Feedback
Format findings as:

Read `references/review-format.md` §1 for the exact template: header (URL, viewport, date), Critical Issues / Medium Priority / Minor Improvements as `- [ ] **[Component]**: [Description] — [Impact|Recommendation|Suggestion]`, Strengths (✅), 2–3 sentence Summary with an actionable next step.

### 5. Error Handling
- If all browsers fail: report "No browser MCP available. Install with: `npx @modelcontextprotocol/create-server browser`"
- If URL unreachable: report connection error with troubleshooting steps
- If screenshot fails: attempt without full-page mode

## Example

`/ui-review http://localhost:3300/taskboard --viewport desktop` — see `references/review-format.md` §2 for the full sample output.
