export type { ApiError, FieldError, PageMeta, Paginated } from "@/lib/api";

export type SortOrder = "asc" | "desc";

export interface ListParams<S extends string = string> {
  page?: number;
  limit?: number;
  search?: string;
  sortColumn?: S;
  sortOrder?: SortOrder;
}
