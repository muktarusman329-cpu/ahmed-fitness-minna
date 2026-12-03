export const PASSWORD_MINIMUM_LENGTH = 8;
export const AUTH_PASSWORD_MINIMUM_LENGTH = 12;
export const PASSWORD_MAXIMUM_LENGTH = 128;

export const PASSWORD_REQUIREMENTS = [
  {
    id: "minimum-length",
    label: `At least ${PASSWORD_MINIMUM_LENGTH} characters`,
    isMet: (password: string) => password.length >= PASSWORD_MINIMUM_LENGTH,
  },
  {
    id: "uppercase",
    label: "An uppercase letter",
    isMet: (password: string) => /[A-Z]/.test(password),
  },
  {
    id: "lowercase",
    label: "A lowercase letter",
    isMet: (password: string) => /[a-z]/.test(password),
  },
  {
    id: "number",
    label: "A number",
    isMet: (password: string) => /\d/.test(password),
  },
  {
    id: "special-character",
    label: "A special character",
    isMet: (password: string) => /[^A-Za-z0-9]/.test(password),
  },
] as const;

export type PasswordStrength = "Weak" | "Fair" | "Good" | "Strong";

export function getPasswordRequirements(password: string) {
  return PASSWORD_REQUIREMENTS.map(({ id, label, isMet }) => ({
    id,
    label,
    isMet: isMet(password),
  }));
}

export function getPasswordValidationError(password: string): string | null {
  if (!password) return "Enter a password.";
  if (password.length < PASSWORD_MINIMUM_LENGTH) {
    return `Use at least ${PASSWORD_MINIMUM_LENGTH} characters.`;
  }
  if (password.length < AUTH_PASSWORD_MINIMUM_LENGTH) {
    return `Use at least ${AUTH_PASSWORD_MINIMUM_LENGTH} characters to meet the current account security policy.`;
  }
  if (password.length > PASSWORD_MAXIMUM_LENGTH) {
    return `Use no more than ${PASSWORD_MAXIMUM_LENGTH} characters.`;
  }
  if (getPasswordRequirements(password).some(({ isMet }) => !isMet)) {
    return "Include an uppercase letter, a lowercase letter, a number, and a special character.";
  }
  return null;
}

export function getPasswordStrength(password: string): PasswordStrength | null {
  if (!password) return null;
  const score = getPasswordRequirements(password).filter(({ isMet }) => isMet).length;
  if (score === PASSWORD_REQUIREMENTS.length && password.length >= AUTH_PASSWORD_MINIMUM_LENGTH) {
    return "Strong";
  }
  if (score >= 4) return "Good";
  if (score >= 2) return "Fair";
  return "Weak";
}
