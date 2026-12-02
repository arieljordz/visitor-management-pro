//types/visitor.types.ts

// Pure domain type (DTO-safe, no Mongoose `Document`)
export interface IVisitor {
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
  createdAt: Date;
  updatedAt: Date;
}
