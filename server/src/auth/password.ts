import bcrypt from "bcryptjs";

// Work factor: each +1 doubles the time to hash. 12 ≈ a few hundred ms, slow enough to make
// guessing passwords from a stolen database very expensive.
const COST = 12;

// bcrypt hash of a random value nobody knows. Compared against when the email doesn't exist,
// so a login takes the same time whether or not the account exists (no account-guessing by timing).
const DUMMY_HASH = "$2b$12$98DvMOHgrjC3SPAMqZkSOOVuy3nzz26TLFkjkPa6.AjElsf2PImXK";

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, COST);
}

// Returns true only if the user exists AND the password matches.
export async function verifyPassword(password: string, hash: string | undefined): Promise<boolean> {
  const matches = await bcrypt.compare(password, hash ?? DUMMY_HASH);
  return hash !== undefined && matches;
}
