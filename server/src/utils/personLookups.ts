// utils/personLookups.ts
// Paged lists of records that point at a visitor and a host (appointments and visits).
// Both lists filter, search, sort and page the same way, so the pipeline lives here once.
import { PipelineStage, type Model } from "mongoose";
import Visitor from "../models/Visitor.model";
import User from "../models/User.model";
import { escapeRegex } from "./helpers";

/** Joins `visitorId` → `visitor` and `hostId` → `host` (name and email only). */
const joinPeople = (): PipelineStage.FacetPipelineStage[] => [
  { $lookup: { from: Visitor.collection.name, localField: "visitorId", foreignField: "_id", as: "visitor" } },
  { $unwind: { path: "$visitor", preserveNullAndEmptyArrays: true } },
  {
    $lookup: {
      from: User.collection.name,
      localField: "hostId",
      foreignField: "_id",
      as: "host",
      pipeline: [{ $project: { name: 1, email: 1 } }],
    },
  },
  { $unwind: { path: "$host", preserveNullAndEmptyArrays: true } },
];

const SEARCHED_FIELDS = [
  "visitor.firstname",
  "visitor.lastname",
  "visitor.fullname",
  "visitor.email",
  "visitor.phone",
  "visitor.company",
  "host.name",
  "purpose",
];

const matchTerm = (term: string): PipelineStage.Match => {
  const rx = { $regex: escapeRegex(term), $options: "i" };
  return { $match: { $or: SEARCHED_FIELDS.map((field) => ({ [field]: rx })) } };
};

export interface PeopleListOptions {
  /** Conditions on the record itself (site, host, status, dates), so indexes can serve them. */
  match: Record<string, unknown>;
  /** Computed fields to add before sorting. */
  addFields?: Record<string, unknown>;
  /** Free text over the visitor, the host and the purpose. */
  term?: string;
  /** A field of the record, or "visitor.…" / "host.…". */
  sortBy: string;
  sortOrder: "asc" | "desc";
  skip?: number;
  limit: number;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
/** An aggregated record with its `visitor` and `host` filled in. */
export type PeopleRow = any;

const plan = (o: PeopleListOptions) => {
  const byPerson = /^(visitor|host)\./.test(o.sortBy);
  const page: PipelineStage.FacetPipelineStage[] = [
    { $sort: { [o.sortBy]: o.sortOrder === "asc" ? 1 : -1, _id: 1 } }, // _id keeps pages stable on ties
    ...(o.skip ? [{ $skip: o.skip }] : []),
    { $limit: o.limit },
  ];
  const base: PipelineStage[] = [{ $match: o.match }, ...(o.addFields ? [{ $addFields: o.addFields }] : [])];
  return { page, base, joinFirst: byPerson || !!o.term };
};

/**
 * One page of rows. Searching or sorting by a person needs every record joined first;
 * otherwise only the rows of the requested page are joined, which keeps the everyday
 * list fast however long the history grows.
 */
export const findWithPeople = async (model: Model<any>, o: PeopleListOptions): Promise<PeopleRow[]> => {
  const { page, base, joinFirst } = plan(o);
  return model.aggregate(
    joinFirst
      ? [...base, ...joinPeople(), ...(o.term ? [matchTerm(o.term)] : []), ...page]
      : [...base, ...page, ...joinPeople()],
  );
};

/** One page of rows plus how many match in total. */
export const pageWithPeople = async (
  model: Model<any>,
  o: PeopleListOptions,
): Promise<{ rows: PeopleRow[]; total: number }> => {
  if (!o.term) {
    const [rows, total] = await Promise.all([findWithPeople(model, o), model.countDocuments(o.match)]);
    return { rows, total };
  }
  // With a search, page and count come from the same joined rows, so join them once.
  const { page, base } = plan(o);
  const [result] = await model.aggregate([
    ...base,
    ...joinPeople(),
    matchTerm(o.term),
    { $facet: { rows: page, total: [{ $count: "count" }] } },
  ]);
  return { rows: result?.rows ?? [], total: result?.total?.[0]?.count ?? 0 };
};
/* eslint-enable @typescript-eslint/no-explicit-any */
