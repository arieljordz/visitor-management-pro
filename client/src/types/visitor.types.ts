export interface Visitor {
  id: string;
  firstname: string;
  middlename?: string;
  lastname: string;
  fullname?: string;
  email?: string;
  phone?: string;
  address?: string;
  company?: string;
  siteId: string;
  createdAt: string;
  updatedAt: string;
}

export type VisitorInput = Pick<Visitor, "firstname" | "lastname"> &
  Partial<Pick<Visitor, "middlename" | "email" | "phone" | "address" | "company">>;
