export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  avatar?: string;
  isEmailVerified: boolean;
  isActive?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserHost {
  id: string;
  name: string;
  email: string;
}
