# Project Recipe Product Specification

## Purpose

Project Recipe is a public recipe-saving and discovery platform. It helps people keep recipes they find online in one place, extract recipe details automatically where permitted, and share selected recipes with other people.

The product is web-first. The initial client is a responsive web application built with Next.js App Router, React, and TypeScript. Expo/React Native is a possible later client, not part of the initial implementation.

## Product principles

- **Private by default:** every new recipe is a private draft owned by its creator. It becomes publicly discoverable only after an explicit publish action.
- **Faithful extraction:** preserve the source’s recipe details and attribution. Do not invent missing ingredients, quantities, units, timings, or instructions.
- **Graceful fallback:** automatic extraction is best effort. Users can review and complete a draft manually when a source cannot be accessed or parsed.
- **Respect source restrictions:** support Instagram, Facebook, YouTube, TikTok, and ordinary websites only through content and access methods permitted by each platform and applicable law. A URL is not a guarantee that its content can be imported.
- **Low operating cost:** favor free tiers, managed services, bounded workloads, and minimal infrastructure. Avoid requiring paid external services for the core application.
- **Provider independence:** extraction and generative-AI providers are replaceable behind an application-owned interface.

## Users and primary journeys

### Save from a URL

1. A signed-in user submits a recipe URL.
2. The application validates and safely fetches the URL, subject to security and source-access rules.
3. The extraction workflow creates a private draft, associating extracted fields with source evidence.
4. The user reviews and edits the draft. Unsupported fields remain blank or are marked unavailable; they are not guessed.
5. The user can save the draft privately or explicitly publish it.

If automatic extraction is unavailable, blocked, or incomplete, the user can create or finish the recipe manually while retaining the source attribution.

### Create manually

1. A signed-in user creates a recipe draft.
2. The user enters recipe details, ingredients, instructions, and optional source attribution.
3. The recipe remains private until the user explicitly publishes it.

### Discover and save public recipes

1. Anyone can browse and view published recipes without signing in.
2. A signed-in user can save a public recipe to their own collection without becoming its owner or changing its publication state.
3. Drafts and private recipes are never returned by public discovery endpoints.

### Authentication

- Support Google OAuth and email/password authentication through Supabase Auth.
- Users manage their own account and recipes.
- Authentication does not imply publication or consent to make a recipe public.

## Functional requirements

### Recipes

- Store a title and optional description, prep/cook/total time, servings, and other supported recipe metadata.
- Store ingredients and ordered instructions as structured child records.
- Permit missing or unknown quantities, units, timings, and other fields. Preserve source wording when structured parsing is uncertain.
- Permit an imported draft to have no title when the source provides none; require the user to enter a title before publication.
- Support create, read, update, and delete for the owner’s recipes.
- Support an explicit publish action and an explicit return-to-private action.
- Public views expose only published recipes and fields intended for publication.
- Preserve attribution and evidence for imported recipe content.

### Import and extraction

- Accept URLs from Instagram, Facebook, YouTube, TikTok, and ordinary websites, subject to access restrictions.
- Prefer permitted structured recipe data and accessible page content. Use platform-authorized interfaces when available; do not bypass authentication, access controls, or anti-bot protections.
- Allow manual entry and correction regardless of extraction outcome.
- Report whether extraction is complete, partial, unavailable, or failed, and retain actionable error categories without exposing secrets or internal infrastructure details.
- Associate extracted fields with the source and available evidence. Mark uncertain or unsupported values for review rather than silently presenting them as confirmed facts.

### Discovery

- Provide public browsing of published recipes, with pagination and basic search/filter capabilities as the dataset permits.
- Never include private recipes in public search, counts, previews, feeds, or metadata.
- Do not promise ranking, recommendation, or social features for the initial release.

## Product scope

### Initial scope

- Responsive web application.
- Supabase PostgreSQL, Auth, and Storage.
- Vercel hosting.
- Google OAuth and email/password sign-in.
- Private recipe drafts, manual editing, explicit publishing, and public recipe viewing.
- Best-effort URL extraction with retained provenance and a usable manual fallback.
- Core operational, security, and accessibility requirements defined in the companion documents.

### Not in initial scope

- Native mobile applications; Expo/React Native remains a possible later client.
- Circumventing platform restrictions, scraping behind login, or downloading protected media.
- Guaranteed extraction from every URL or social platform.
- Recipe nutrition or dietary claims unless sourced, verified, and explicitly modeled later.
- Payments, subscriptions, messaging, comments, or a complex recommendation system.

## Acceptance criteria

- A new recipe is private and cannot be viewed by another user or anonymously.
- Only an explicit owner action can publish a recipe; a published recipe can be made private again by its owner.
- Anonymous users can view published recipes but cannot access private recipes or owner-only data.
- Users can create and edit recipes manually when importing is unavailable.
- Imported content retains a source URL/attribution and available field-level evidence.
- The application never fills absent or uncertain ingredient quantities, measurements, timings, or instructions with generated guesses.
- An import with no source title remains untitled until the user supplies one; publication requires a title.
- URL import rejects unsafe destinations and unsafe redirects, and enforces response size, content type, and time limits.
- All API operations enforce authentication and authorization on the server, with Supabase Row Level Security as a data-layer boundary.
- Automated tests cover the access boundaries, publishing transitions, extraction safety, and no-invention requirements described in `IMPLEMENTATION_PLAN.md`.

## Companion documents

- `ARCHITECTURE.md` defines system boundaries and runtime responsibilities.
- `DATABASE_SCHEMA.md` defines persistent entities and access policies.
- `API_CONTRACTS.md` defines web API behavior.
- `AI_EXTRACTION.md` defines extraction and evidence handling.
- `SECURITY.md` defines security controls and threat mitigations.
- `DESIGN_SYSTEM.md` defines UX and visual principles.
- `IMPLEMENTATION_PLAN.md` defines delivery phases and verification criteria.
