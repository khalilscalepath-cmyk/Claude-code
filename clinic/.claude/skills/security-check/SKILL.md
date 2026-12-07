---
name: security-check
description: Review clinic app changes for tenant leaks, auth gaps, secret handling and patient-data exposure. Use before committing anything that touches the database, API routes, server actions, auth, env/config, logging, or staff screens, and when asked for a security review.
---

# Security check

Patient contact details and visit history are sensitive. Default to least access, least data.

## Walk the diff for these
1. **Tenant scoping.** Every query on a table in `TENANT_TABLES` (`src/db/tenant.ts`) filters
   by `clinic_id` via `inClinic(table, clinicId, ...)`, with `clinicId` from the signed-in
   staff member's session, never from the URL, form body or query string. Look for `.from(x)`
   without `inClinic`. Joins: scope both sides.
2. **New table?** It has a non-null `clinic_id` (or is `clinics` itself), `.enableRLS()`, and is
   added to `TENANT_TABLES`. `tests/unit/architecture.test.ts` checks the first two.
3. **Auth.** Staff-only pages and actions check the session *and* role on the server. Hiding a
   button is not access control. Patients never log in: patient links carry an unguessable,
   single-purpose token that expires, never a contact or appointment id.
4. **Input.** Every server action and route handler parses input with zod before use. Phone
   numbers go through `normalizePhone`.
5. **Output.** Staff screens show `maskPhone()`d numbers unless the person is calling. API
   responses return only the fields the screen uses. Check the RSC payload too — props passed
   to client components are visible to the browser.
6. **Logs and errors.** Log through `src/lib/log.ts` (redacts phones, emails and secret-looking
   keys). Never log a message body, a full phone/email or a request body. Error messages to the
   browser say what to do next, never the internals.
7. **Secrets.** New config → name in `.env.example`, schema in `src/lib/env.ts`, value set by a
   person. Never read, print or write `.env` (the hooks block it). `pnpm secrets:scan`.
8. **Internal pages.** Anything under `src/app/(internal)` calls `requireInternalRoutes()`.
9. **Dependencies.** New package? Justify it, pin it, and run `pnpm audit --prod`.

## Output
List findings by severity (must-fix / should-fix / note) with file:line and the concrete fix.
If nothing is wrong, say which of the nine you checked.
