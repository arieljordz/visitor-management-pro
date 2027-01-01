// services/backup/tables.ts
// What a backup holds, and the rules every record in a file must meet. Left out on purpose:
// usertokens (invite and reset links) and the restore's own state.
// tests/backup.test.ts fails when a model gets a collection or field that is missing here.
import { mongo, type Schema } from "mongoose";
import { z } from "zod";
import Appointment from "../../models/Appointment.model";
import Site from "../../models/Site.model";
import User from "../../models/User.model";
import Visit, { VISIT_TYPES } from "../../models/Visit.model";
import Visitor from "../../models/Visitor.model";
import { BADGE_LABEL_SIZES } from "../../types/site.types";
import { USER_ROLES } from "../../types/user.types";
import { isValidTimeZone } from "../../utils/timezone";
import { APPOINTMENT_STATUSES, VISIT_STATUSES } from "../../utils/transitions";
import type { Doc } from "./format";

const { ObjectId, Int32 } = mongo.BSON;

const id = z.instanceof(ObjectId);
const date = z.date();
/** Numbers keep their BSON type, so they arrive as Int32, Long or Double objects. */
const wholeNumber = z.custom((v) => {
  const type = (v as { _bsontype?: string } | null)?._bsontype;
  return (type === "Int32" || type === "Long" || type === "Double") && Number.isSafeInteger(Number(v)) && Number(v) >= 0;
});
const text = (max: number) => z.string().max(max);
const required = (max: number) => text(max).refine((v) => v.trim() !== "");
/** Simpler than the models' pattern, which can take very long on a hostile value. */
const email = text(320)
  .regex(/^[^\s@]+@[^\s@]+$/)
  .refine((v) => v === v.toLowerCase());

const base = { _id: id, createdAt: date.optional(), updatedAt: date.optional(), __v: wholeNumber.optional() };

export interface Table {
  name: string;
  indexes: ReturnType<Schema["indexes"]>;
  /** strict(): a field the app does not know is refused. */
  schema: z.AnyZodObject;
  /** Field → the collection its id must exist in. */
  refs: Record<string, string>;
  /** Values no two records may share; null when the rule does not apply to this record. */
  unique: Record<string, (r: Doc) => string | null>;
  /** Filled in when a record has no such field (written before the field existed). */
  defaults: () => Doc;
}

interface ModelLike {
  collection: { name: string };
  schema: { indexes(): Table["indexes"] };
}

const table = (model: ModelLike, rest: Pick<Table, "schema"> & Partial<Table>): Table => ({
  name: model.collection.name,
  indexes: model.schema.indexes(),
  refs: {},
  unique: {},
  defaults: () => ({}),
  ...rest,
});

/** In the order they are written and loaded: a record only refers to collections above its own. */
export const TABLES: Table[] = [
  table(Site, {
    schema: z
      .object({
        ...base,
        name: required(100),
        address: text(200).nullish(),
        timezone: z.string().refine(isValidTimeZone),
        badgeLabelSize: z.enum(BADGE_LABEL_SIZES),
      })
      .strict(),
    defaults: () => ({ timezone: "UTC", badgeLabelSize: "4x3" }),
  }),
  table(User, {
    schema: z
      .object({
        ...base,
        name: required(50),
        email,
        password: z
          .string()
          .regex(/^\$2[aby]\$\d\d\$[./A-Za-z0-9]{53}$/) // a bcrypt hash, never a plain password
          .nullish(),
        avatar: text(100_000).nullish(),
        role: z.enum(USER_ROLES),
        siteId: id,
        isActive: z.boolean(),
        isEmailVerified: z.boolean(),
        tokenVersion: wholeNumber,
        lastLoginAt: date.nullish(),
      })
      .strict(),
    refs: { siteId: "sites" },
    unique: { email: (r) => r.email },
    // isActive is not guessed: a missing one must not let a deactivated account back in.
    defaults: () => ({ avatar: "", isEmailVerified: false, tokenVersion: new Int32(0) }),
  }),
  table(Visitor, {
    schema: z
      .object({
        ...base,
        firstname: required(50),
        middlename: text(50).nullish(),
        lastname: required(50),
        fullname: text(200).nullish(),
        email: email.or(z.literal("")).nullish(),
        phone: text(20).nullish(),
        address: text(200).nullish(),
        company: text(100).nullish(),
        siteId: id,
      })
      .strict(),
    refs: { siteId: "sites" },
  }),
  table(Appointment, {
    schema: z
      .object({
        ...base,
        visitorId: id,
        hostId: id,
        createdBy: id,
        siteId: id,
        purpose: required(200),
        scheduledAt: date,
        status: z.enum(APPOINTMENT_STATUSES),
        decidedAt: date.nullish(),
        decidedBy: id.nullish(),
        declineReason: text(300).nullish(),
      })
      .strict(),
    refs: { visitorId: "visitors", hostId: "users", createdBy: "users", siteId: "sites", decidedBy: "users" },
    defaults: () => ({ decidedAt: null, decidedBy: null }),
  }),
  table(Visit, {
    schema: z
      .object({
        ...base,
        visitorId: id,
        hostId: id,
        appointmentId: id.nullish(),
        siteId: id,
        purpose: required(200),
        type: z.enum(VISIT_TYPES),
        status: z.enum(VISIT_STATUSES),
        expectedAt: date.nullish(),
        checkInAt: date.nullish(),
        checkOutAt: date.nullish(),
        checkedInBy: id.nullish(),
        checkedOutBy: id.nullish(),
        autoCheckedOut: z.boolean(),
        qrToken: required(200),
      })
      .strict(),
    refs: {
      visitorId: "visitors",
      hostId: "users",
      appointmentId: "appointments",
      siteId: "sites",
      checkedInBy: "users",
      checkedOutBy: "users",
    },
    unique: {
      "QR code": (r) => r.qrToken,
      // The same rule as the one_open_visit_per_visitor index.
      "visitor checked in": (r) => (r.status === "checked_in" ? `${r.siteId}/${r.visitorId}` : null),
    },
    defaults: () => ({
      appointmentId: null,
      expectedAt: null,
      checkInAt: null,
      checkOutAt: null,
      checkedInBy: null,
      checkedOutBy: null,
      autoCheckedOut: false,
    }),
  }),
];

/** What is wrong with a record, by field name only (never its values), or null. */
export const recordProblem = (t: Table, record: Doc): string | null => {
  const result = t.schema.safeParse(record);
  if (result.success) return null;
  const issue = result.error.issues[0];
  return issue.code === "unrecognized_keys"
    ? "it has a field this version of the app does not know"
    : `"${issue.path.join(".")}" is missing or not valid`;
};
