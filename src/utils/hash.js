import CryptoJS from "crypto-js";

export const hashPassword = (password) => {
  return CryptoJS.SHA256(password).toString();
};

export const verifyPassword = (plainPassword, hashedPassword) => {
  if (!hashedPassword) return false;
  // Check if it matches the new SHA-256 hash
  if (hashPassword(plainPassword) === hashedPassword) {
    return true;
  }
  // Fallback for older PBKDF2 hashed passwords
  const salt = "PMB_SECURE_SALT_2026";
  const pbkdf2Hash = CryptoJS.PBKDF2(plainPassword, salt, { keySize: 512 / 32, iterations: 10000 }).toString(CryptoJS.enc.Hex);
  return pbkdf2Hash === hashedPassword;
};