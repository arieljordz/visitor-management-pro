export interface Visitor {
  id: string;
  firstname: string;
  middlename?: string;
  lastname: string;
  fullname?: string;
  email: string;
  phone: string;
  address: string;
  company?: string;
  hostId?: string | { id?: string; _id?: string; name: string; email: string };
  createdAt: string;
  updatedAt: string;
}

export type VisitorInput = Pick<Visitor, "firstname" | "lastname" | "email" | "phone" | "address"> &
  Partial<Pick<Visitor, "middlename" | "company">>;
