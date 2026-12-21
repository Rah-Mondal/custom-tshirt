import { UserRole } from '../utils/jwt';

declare global {
  namespace Express {
    interface AuthUser {
      id: number;
      email: string;
      role: UserRole;
      name?: string;
    }

    interface Request {
      user?: AuthUser;
      rawBody?: Buffer;
    }
  }
}

export {};
