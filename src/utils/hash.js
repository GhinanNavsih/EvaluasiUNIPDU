import CryptoJS from "crypto-js";

export const hashPassword = (password) => {
  const salt = "PMB_SECURE_SALT_2026";
  const hash = CryptoJS.PBKDF2(password, salt, { keySize: 512 / 32, iterations: 10000 });
  return hash.toString(CryptoJS.enc.Hex);
};

export const verifyPassword = (plainPassword, hashedPassword) => {
  if (!hashedPassword) return false;
  if (hashPassword(plainPassword) === hashedPassword) {
    return true;
  }
  return CryptoJS.SHA256(plainPassword).toString() === hashedPassword;
};