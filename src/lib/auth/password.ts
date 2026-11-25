import bcrypt from "bcryptjs";

const BCRYPT_COST_FACTOR = 12;

// Precomputed valid cost-12 bcrypt hash used to keep missing-user / Google-only
// login timing consistent with real password verification.
const DUMMY_PASSWORD_HASH =
  "$2b$12$OPVdCMBC85Xr9KRBSJ9Vc..uUcF1q7iD0TiUNtRMRoKgqPk2gdSxq";

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_COST_FACTOR);
}

export async function verifyDummyPassword(password: string): Promise<void> {
  await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
}

export async function verifyPassword(
  password: string,
  passwordHash: string | null | undefined
): Promise<boolean> {
  if (!passwordHash) {
    await verifyDummyPassword(password);
    return false;
  }

  return bcrypt.compare(password, passwordHash);
}
