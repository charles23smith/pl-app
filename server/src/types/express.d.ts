// Tells TypeScript that requests can carry the logged-in user (set by requireAuth).
declare global {
  namespace Express {
    interface Request {
      user?: { id: number; email: string };
    }
  }
}

export {};
