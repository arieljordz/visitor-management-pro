// utils/toJSON.ts

/**
 * Mongoose `toJSON` options shared by every model: `_id` becomes a string `id`, `__v` goes,
 * and so do the `hidden` fields. Applies whenever a document is sent in a response.
 */
export const toJSONWithId = (...hidden: string[]) => ({
  transform(_doc: unknown, ret: Record<string, unknown>) {
    ret.id = String(ret._id);
    for (const key of ["_id", "__v", ...hidden]) delete ret[key];
    return ret;
  },
});
