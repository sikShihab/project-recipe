# Project Recipe Design System

## Experience goals

- Make saving, reviewing, and finding recipes feel calm, practical, and trustworthy.
- Make the difference between private drafts and published recipes unmistakable.
- Present imported content as a draft that may be incomplete, not as verified truth.
- Keep the experience responsive and accessible across mobile and desktop browsers.

## Product UX principles

1. **Clarity over decoration:** prioritize recipe title, ingredients, ordered instructions, and source attribution.
2. **Private until chosen:** show clear private/draft status and an explicit publish action with a confirmation or clear consequence.
3. **Honest extraction:** distinguish source-backed fields, user edits, missing values, and uncertain extraction. Never display invented completeness.
4. **Manual control:** users can edit, remove, reorder, and complete recipe details without needing AI.
5. **Progressive disclosure:** keep optional metadata and technical extraction details secondary to the cooking workflow.
6. **Resilient interaction:** communicate loading, partial results, unsupported sources, and errors with a clear next action.

## Visual direction

Use a warm, food-oriented visual language with restrained color, generous whitespace, readable typography, and strong contrast. Avoid relying on color alone for status, and avoid decorative elements that compete with recipe content. The exact palette, font stack, and token values should be selected during UI implementation and documented in the shared theme rather than duplicated in components.

## Shared interface patterns

- Use consistent page layouts, spacing, typography hierarchy, form controls, buttons, dialogs, badges, and alerts.
- Primary action is visually distinct; destructive actions are separated and confirmed.
- Draft/private and published states have both text labels and distinct visual cues.
- Recipe cards use stable image aspect ratios and graceful fallbacks when no image is available.
- Ingredient quantities and units remain visibly absent when unknown; do not render placeholders that imply an inferred value.
- Instructions are numbered and readable without requiring color or icon interpretation.
- Source attribution is visible on recipe detail pages and remains legible on narrow screens.
- Extraction feedback explains that the result needs review and offers edit/manual completion.
- Forms provide field-level validation, preserve user input on failure, and support keyboard-only use.

## Responsive behavior

- Design from narrow mobile screens upward; recipe reading and ingredient review are core mobile use cases.
- Avoid horizontal scrolling for primary recipe content.
- Use touch targets and spacing appropriate for touch input.
- Keep navigation and major actions discoverable at small widths without obscuring recipe content.
- Ensure large ingredient/instruction lists remain usable on desktop and mobile.

## Accessibility

- Target WCAG 2.2 AA for core flows.
- Use semantic headings, landmarks, labels, and buttons; maintain logical focus order and visible focus indicators.
- Ensure keyboard access to authentication, editing, publishing, search, and dialogs.
- Announce async extraction status and validation errors to assistive technology.
- Provide text alternatives for meaningful images; mark decorative imagery appropriately.
- Maintain sufficient text/control contrast and do not encode state by color alone.
- Respect reduced-motion preferences and avoid flashing or unnecessary animation.

## Content and interaction language

- Use plain language and explain platform limitations without blaming the user.
- Label extracted recipes as drafts requiring review.
- Explain missing details honestly (for example, “Not provided by the source”) rather than inserting a plausible value.
- Confirmation copy for publishing should state that the recipe becomes visible to the public; unpublishing should state that it becomes private again.
- Errors should be actionable, concise, and free of internal technical details.

## Design acceptance criteria

- A user can tell whether a recipe is private or public from both list and detail views.
- A user can complete the manual recipe flow with keyboard and assistive technology.
- A user can identify source attribution and extraction uncertainty.
- Layout remains usable at narrow viewport widths and browser zoom.
- Empty, loading, partial, error, and success states are defined for important flows.
