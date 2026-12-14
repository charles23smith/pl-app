import { eq } from "drizzle-orm";
import { Router } from "express";
import { clearSessionCookie, readSessionCookie, setSessionCookie } from "../auth/cookie.js";
import { hashPassword, verifyPassword } from "../auth/password.js";
import { createSession, deleteSession } from "../auth/sessions.js";
import { db } from "../db/index.js";
import { isUniqueViolation } from "../db/errors.js";
import { progression, users } from "../db/schema.js";
import { type Category, DEFAULT_INCREMENTS } from "../defaults.js";
import { HttpError } from "../errors.js";
import { currentUser, requireAuth } from "../middleware/requireAuth.js";
import { loginBody, registerBody } from "../schemas.js";

export const authRouter = Router();

// POST /auth/register → 201 { id, email } + session cookie
authRouter.post("/register", async (req, res) => {
  const { email, password } = registerBody.parse(req.body);
  const passwordHash = await hashPassword(password);

  let user: { id: number; email: string };
  try {
    // One transaction: the user and their default progression rows are created together or not at all.
    user = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(users)
        .values({ email, passwordHash })
        .returning({ id: users.id, email: users.email });
      await tx.insert(progression).values(
        Object.entries(DEFAULT_INCREMENTS).map(([category, increment]) => ({
          userId: created.id,
          category: category as Category,
          increment,
        })),
      );
      return created;
    });
  } catch (err) {
    // Rely on the UNIQUE constraint rather than checking first: two sign-ups at the same moment
    // could both pass a "does it exist?" check, but only one can pass the constraint.
    if (isUniqueViolation(err)) throw new HttpError(409, "An account with this email already exists");
    throw err;
  }

  const session = await createSession(user.id);
  setSessionCookie(res, session.token, session.expiresAt);
  res.status(201).json(user);
});

// POST /auth/login → 200 { id, email } + session cookie
authRouter.post("/login", async (req, res) => {
  const { email, password } = loginBody.parse(req.body);

  const [user] = await db
    .select({ id: users.id, email: users.email, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.email, email));

  // Same message whether the email or the password is wrong, so it doesn't reveal which emails exist.
  if (!(await verifyPassword(password, user?.passwordHash))) {
    throw new HttpError(401, "Invalid email or password");
  }

  const session = await createSession(user.id);
  setSessionCookie(res, session.token, session.expiresAt);
  res.json({ id: user.id, email: user.email });
});

// POST /auth/logout → 204. Deletes the session server-side, so the old cookie is useless even if copied.
authRouter.post("/logout", async (req, res) => {
  const token = readSessionCookie(req);
  if (token) await deleteSession(token);
  clearSessionCookie(res);
  res.status(204).end();
});

// GET /auth/me → 200 { id, email } or 401
authRouter.get("/me", requireAuth, (req, res) => {
  res.json(currentUser(req));
});
