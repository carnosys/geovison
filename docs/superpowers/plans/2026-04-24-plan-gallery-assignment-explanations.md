# Plan Gallery Assignment Explanations Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move generated land-use assignment explanations into the Plan Gallery map interaction, with hover preview and click-to-pin full details.

**Architecture:** Reuse the selected Plan Gallery plan assignment map as the source of truth. Add typed hover/click callbacks to the existing Leaflet and DeckGL map components, then let `PlanGalleryPage` fetch explanations only when a user clicks an assigned parcel.

**Tech Stack:** React 18, TypeScript, Leaflet/React-Leaflet, DeckGL, FastAPI-backed `apiClient.explainSpatialAssignment`.

---

## Chunk 1: Plan Gallery Explanation Interaction

### Task 1: Regression Check

**Files:**
- Create: `frontend/scripts/check-plan-gallery-assignment-explanations.mjs`

- [ ] **Step 1: Write the failing check**

Create a Node script that verifies:
- `ParcelMap` exposes `onParcelHover`.
- `DeckGLMap` exposes `onParcelHover`.
- `PlanGalleryPage` calls `apiClient.explainSpatialAssignment`.
- Plan Gallery passes hover and click handlers into both map modes.

- [ ] **Step 2: Run the check to verify it fails**

Run: `node frontend/scripts/check-plan-gallery-assignment-explanations.mjs`
Expected: FAIL before implementation.

### Task 2: Map Component Callbacks

**Files:**
- Modify: `frontend/src/components/map/ParcelMap.tsx`
- Modify: `frontend/src/components/map/DeckGLMap/DeckGLMap.tsx`

- [ ] **Step 1: Add callback props**

Add optional `onParcelHover?: (apn: string | null, properties: any | null, feature: any | null) => void` to both map components.

- [ ] **Step 2: Wire hover events**

For Leaflet, call `onParcelHover(apn, props, feature)` on mouseover and `onParcelHover(null, null, null)` on mouseout.
For DeckGL, call the same callback from `onHover`.

### Task 3: Plan Gallery State and UI

**Files:**
- Modify: `frontend/src/pages/PlanGalleryPage/PlanGalleryPage.tsx`
- Modify: `frontend/src/pages/PlanGalleryPage/PlanGalleryPage.css`

- [ ] **Step 1: Add hover preview state**

Store the currently hovered assigned parcel and show a compact overlay in the Plan Gallery map wrapper with parcel id and assigned land use.

- [ ] **Step 2: Add click-to-pin explanation state**

On click, if the parcel is assigned in the selected plan, request `/spatial/explain-assignment` through `apiClient.explainSpatialAssignment`.

- [ ] **Step 3: Render the pinned explanation panel**

Render loading, error, and successful explanation states in the comparison sidebar. Do not show an error for unassigned hover; clicking an unassigned parcel should show a quiet local message.

- [ ] **Step 4: Pass handlers into both map modes**

Pass hover and click handlers to both `ParcelMap` and `DeckGLMap`.

### Task 4: Verification

**Files:**
- Test: `frontend/scripts/check-plan-gallery-assignment-explanations.mjs`

- [ ] **Step 1: Run the regression check**

Run: `node frontend/scripts/check-plan-gallery-assignment-explanations.mjs`
Expected: PASS.

- [ ] **Step 2: Build frontend**

Run: `npm run build` from `frontend`
Expected: exit code 0.
