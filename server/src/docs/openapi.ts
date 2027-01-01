// docs/openapi.ts
// The API reference shown at /api/docs (never in production). Requests come from the same zod
// schemas the routes validate with, so fields and limits cannot drift from the code. What is
// written by hand here is the list of endpoints; tests/docs.test.ts fails when a route is
// missing from it, or listed but gone. How things work and why: docs/ARCHITECTURE.md.
import { OpenApiGeneratorV3, OpenAPIRegistry, extendZodWithOpenApi } from "@asteasolutions/zod-to-openapi";
import { z, type AnyZodObject } from "zod";
import type { RequestSchemas } from "../middleware/validate.middleware";
import * as appointments from "../schemas/appointment.schemas";
import * as auth from "../schemas/auth.schemas";
import * as backup from "../schemas/backup.schemas";
import * as sites from "../schemas/site.schemas";
import * as users from "../schemas/user.schemas";
import * as visitors from "../schemas/visitor.schemas";
import * as visits from "../schemas/visit.schemas";

extendZodWithOpenApi(z);

type Method = "get" | "post" | "put" | "patch" | "delete";

export interface Endpoint {
  method: Method;
  /** Express style, without the /api prefix: "/visits/:id/check-in". */
  path: string;
  /** Who may call it. "public" needs no access token. */
  roles: string;
  summary: string;
  /** Behaviour a caller would not guess from the name. */
  notes?: string;
  request?: RequestSchemas;
  /** Success status, 200 unless given. */
  status?: number;
  /** Rule conflicts this endpoint can answer with 409. */
  conflict?: string;
  /** The response is a file instead of the JSON envelope. */
  file?: string;
}

const ALL = "admin, receptionist, host";
const DESK = "admin, receptionist";
const DECIDERS = "admin, host (own)";

export const ENDPOINTS: Endpoint[] = [
  // ---------------------------------------------------------------- auth
  { method: "post", path: "/auth/login", roles: "public", summary: "Sign in", request: auth.loginSchema,
    notes: "Returns `{ accessToken, user }` and sets the httpOnly refresh cookie." },
  { method: "post", path: "/auth/refresh", roles: "public", summary: "Get a new access token",
    notes: "Uses the refresh cookie. Called on app load and once after a 401." },
  { method: "post", path: "/auth/logout", roles: "public", summary: "Clear the refresh cookie" },
  { method: "get", path: "/auth/me", roles: ALL, summary: "The signed-in user" },
  { method: "post", path: "/auth/forgot-password", roles: "public", summary: "Email a reset link", request: auth.forgotPasswordSchema,
    notes: "Answers the same whether or not the account exists." },
  { method: "post", path: "/auth/reset-password", roles: "public", summary: "Set a new password from a reset link", request: auth.resetPasswordSchema,
    notes: "Signs out every session of that user." },
  { method: "get", path: "/auth/invite/:token", roles: "public", summary: "Check an invite link", request: auth.inviteTokenSchema },
  { method: "post", path: "/auth/accept-invite", roles: "public", summary: "Accept an invite and sign in", request: auth.acceptInviteSchema },

  // ---------------------------------------------------------------- users
  { method: "get", path: "/users/me", roles: ALL, summary: "My profile" },
  { method: "patch", path: "/users/me", roles: ALL, summary: "Edit my profile", request: users.updateMeSchema },
  { method: "patch", path: "/users/me/password", roles: ALL, summary: "Change my password", request: users.changePasswordSchema,
    notes: "Signs out my other sessions; returns a fresh access token for this one." },
  { method: "get", path: "/users", roles: "admin; receptionist with role=host", summary: "List users", request: users.listUsersSchema,
    notes: "Receptionists get active hosts only (id, name, email, role), for the host picker." },
  { method: "get", path: "/users/stats", roles: "admin", summary: "User counts" },
  { method: "post", path: "/users/invite", roles: "admin", summary: "Invite a user", request: users.inviteUserSchema, status: 201,
    conflict: "the email is already in use" },
  { method: "get", path: "/users/:id", roles: "admin", summary: "One user", request: users.userIdSchema },
  { method: "patch", path: "/users/:id", roles: "admin", summary: "Edit a user", request: users.updateUserSchema,
    conflict: "the email is already in use" },
  { method: "patch", path: "/users/:id/status", roles: "admin", summary: "Activate or deactivate a user", request: users.setStatusSchema,
    notes: "Deactivating also returns `meta: { upcomingVisits, pendingRequests }`: what the host still has open." },
  { method: "post", path: "/users/:id/resend-invite", roles: "admin", summary: "Send the invite again", request: users.userIdSchema },

  // ---------------------------------------------------------------- sites
  { method: "get", path: "/sites/:id", roles: ALL, summary: "Site details", request: sites.siteIdSchema,
    notes: "Everyone except admins can read only their own site." },
  { method: "patch", path: "/sites/:id", roles: "admin", summary: "Edit the site", request: sites.updateSiteSchema },

  // ---------------------------------------------------------------- visitors
  { method: "get", path: "/visitors", roles: DESK, summary: "List visitors", request: visitors.listVisitorsSchema },
  { method: "post", path: "/visitors", roles: DESK, summary: "Add a visitor", request: visitors.createVisitorSchema, status: 201 },
  { method: "get", path: "/visitors/stats", roles: DESK, summary: "Visitor counts" },
  { method: "get", path: "/visitors/:id", roles: DESK, summary: "One visitor", request: visitors.visitorIdSchema },
  { method: "put", path: "/visitors/:id", roles: DESK, summary: "Edit a visitor", request: visitors.updateVisitorSchema,
    notes: "Only the fields sent are changed. An empty string clears an optional field." },
  { method: "delete", path: "/visitors/:id", roles: DESK, summary: "Delete a visitor", request: visitors.visitorIdSchema,
    conflict: "the visitor has appointments or visits" },

  // ---------------------------------------------------------------- appointments
  { method: "get", path: "/appointments", roles: ALL, summary: "List appointments", request: appointments.listAppointmentsSchema,
    notes: "Hosts always get their own only." },
  { method: "post", path: "/appointments", roles: ALL, summary: "Book an appointment", request: appointments.createAppointmentSchema, status: 201,
    notes: "Send either `visitorId` or `visitor`. Booking for yourself is approved at once; for another host it waits for them. Days before today (site time) are refused with 400." },
  { method: "get", path: "/appointments/stats", roles: DESK, summary: "Appointment counts by status" },
  { method: "get", path: "/appointments/:id", roles: ALL, summary: "One appointment", request: appointments.appointmentIdSchema },
  { method: "put", path: "/appointments/:id", roles: ALL, summary: "Edit an appointment", request: appointments.updateAppointmentSchema,
    notes: "Never changes the status. The expected visit follows, and the visitor is invited again when the time or visitor changes.",
    conflict: "it is declined or cancelled, or an approved one would change host" },
  { method: "post", path: "/appointments/:id/approve", roles: DECIDERS, summary: "Approve a request", request: appointments.appointmentIdSchema,
    notes: "Creates the expected visit and emails the visitor a QR code.", conflict: "it is not pending, or its day has passed" },
  { method: "post", path: "/appointments/:id/decline", roles: DECIDERS, summary: "Decline a request", request: appointments.declineAppointmentSchema,
    notes: "Emails whoever booked it.", conflict: "it is not pending" },
  { method: "post", path: "/appointments/:id/cancel", roles: DECIDERS, summary: "Cancel an approved appointment", request: appointments.appointmentIdSchema,
    notes: "Also cancels the expected visit and emails the visitor.", conflict: "it is not approved, or the visitor has already arrived" },
  { method: "delete", path: "/appointments/:id", roles: "admin", summary: "Delete an appointment", request: appointments.appointmentIdSchema,
    notes: "For clean-up; everyday use is cancel. The visitor is not emailed.", conflict: "it has a recorded visit" },

  // ---------------------------------------------------------------- visits
  { method: "get", path: "/visits", roles: ALL, summary: "Visit history", request: visits.listVisitsSchema,
    notes: "`from` and `to` are the site's calendar days, inclusive. Hosts always get their own only." },
  { method: "get", path: "/visits/export.csv", roles: DESK, summary: "Visit history as CSV", request: visits.exportVisitsSchema, file: "text/csv",
    notes: "Same filters as the list. Up to 50,000 rows; `X-Truncated: true` when there were more." },
  { method: "post", path: "/visits/lookup", roles: DESK, summary: "Find by QR code, name, email, phone or company", request: visits.lookupSchema,
    notes: "A POST so that names and QR tokens stay out of URLs and access logs." },
  { method: "get", path: "/visits/on-site", roles: DESK, summary: "Everyone on site now" },
  { method: "get", path: "/visits/expected-today", roles: DESK, summary: "Visits still expected today" },
  { method: "post", path: "/visits/walk-in", roles: DESK, summary: "Record and check in a walk-in", request: visits.walkInSchema, status: 201,
    notes: "Send either `visitorId` or `visitor`. Emails the host.", conflict: "the visitor is already on site" },
  { method: "post", path: "/visits/:id/check-in", roles: DESK, summary: "Check in", request: visits.visitIdSchema,
    notes: "Emails the host.", conflict: "the visit is not expected, is expected on another day, or the visitor is already on site" },
  { method: "post", path: "/visits/:id/check-out", roles: DESK, summary: "Check out", request: visits.visitIdSchema,
    conflict: "the visit is not checked in" },
  { method: "get", path: "/visits/:id/badge", roles: DESK, summary: "What the badge prints", request: visits.visitIdSchema,
    conflict: "the visit is neither expected nor checked in" },

  // ---------------------------------------------------------------- dashboard
  { method: "get", path: "/dashboard/summary", roles: ALL, summary: "Today's counts and lists",
    notes: "Hosts get their own visitors and requests only." },

  // ---------------------------------------------------------------- backup
  { method: "get", path: "/backup/status", roles: "admin", summary: "Is a restore running, and how did the last one end" },
  { method: "post", path: "/backup/download", roles: "admin", summary: "Download a backup", request: backup.downloadBackupSchema, file: "application/gzip",
    notes: "Asks for the password again. Holds personal data and staff password hashes, but no admin password." },
  { method: "post", path: "/backup/check", roles: "admin", summary: "Check a backup file without changing anything",
    notes: "The request body is the file itself (`application/gzip`, up to 50 MB). Returns when it was made and the record counts, now and in the file." },
  { method: "post", path: "/backup/confirm", roles: "admin", summary: "Confirm a restore with the password", request: backup.confirmRestoreSchema,
    notes: "Returns a `ticket` for one restore, valid for five minutes." },
  { method: "post", path: "/backup/restore", roles: "admin", summary: "Replace ALL data with a backup", status: 202,
    notes: "The request body is the file; the ticket goes in the `X-Restore-Ticket` header. Runs in the background: follow it in `/backup/status`. Until it ends, every change anywhere gets a 503." },
];

const DESCRIPTION = `All paths start with \`/api\`.

**Signing in.** Run \`POST /auth/login\`, copy \`accessToken\` into **Authorize**, and call the rest. Tokens last 15 minutes.

**Responses.** Success: \`{ success: true, data, meta?, message? }\`. Failure: \`{ success: false, message, errors?: [{ field, message }] }\`.

**Times** are UTC; "today" is the site's calendar day.

**Careful:** "Try it out" calls the server you are on, with its real database.`;

const openApiPath = (path: string) => `/api${path.replace(/:(\w+)/g, "{$1}")}`;

export const buildOpenApiDocument = () => {
  const registry = new OpenAPIRegistry();
  const bearer = registry.registerComponent("securitySchemes", "accessToken", {
    type: "http",
    scheme: "bearer",
    bearerFormat: "JWT",
  });
  const success = registry.register(
    "Success",
    z.object({
      success: z.literal(true),
      message: z.string().optional(),
      data: z.unknown(),
      meta: z.record(z.unknown()).optional(),
    }),
  );
  const failure = registry.register(
    "Failure",
    z.object({
      success: z.literal(false),
      message: z.string(),
      errors: z.array(z.object({ field: z.string(), message: z.string() })).optional(),
    }),
  );
  const fails = (description: string) => ({ description, content: { "application/json": { schema: failure } } });

  for (const e of ENDPOINTS) {
    const { params, query, body } = e.request ?? {};
    const isPublic = e.roles === "public";
    registry.registerPath({
      method: e.method,
      path: openApiPath(e.path),
      tags: [e.path.split("/")[1]],
      summary: e.summary,
      description: [`**Roles:** ${e.roles}`, e.notes].filter(Boolean).join("\n\n"),
      security: isPublic ? [] : [{ [bearer.name]: [] }],
      request: {
        ...(params ? { params: params as AnyZodObject } : {}),
        ...(query ? { query: unwrap(query) } : {}),
        ...(body ? { body: { content: { "application/json": { schema: body } } } } : {}),
      },
      responses: {
        [e.status ?? 200]: {
          description: "Success",
          content: e.file ? { [e.file]: { schema: z.string() } } : { "application/json": { schema: success } },
        },
        ...(e.request ? { 400: fails("Invalid input; `errors` names each field") } : {}),
        ...(isPublic ? {} : { 401: fails("Missing, expired or revoked access token"), 403: fails("Your role may not do this") }),
        ...(params && !isPublic ? { 404: fails("Not found, or not yours to see") } : {}),
        ...(e.conflict ? { 409: fails(`Refused when ${e.conflict}`) } : {}),
      },
    });
  }

  return new OpenApiGeneratorV3(registry.definitions).generateDocument({
    openapi: "3.0.3",
    info: { title: "Visitor Management Pro API", version: "1.0.0", description: DESCRIPTION },
    servers: [{ url: "/" }],
  });
};

/** Query parameters must be a plain object; cross-field checks (`refine`) wrap it. */
function unwrap(schema: NonNullable<RequestSchemas["query"]>): AnyZodObject {
  return (schema instanceof z.ZodEffects ? schema.innerType() : schema) as AnyZodObject;
}
