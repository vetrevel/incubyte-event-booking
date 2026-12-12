const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface LoginFieldErrors {
  email?: string;
  password?: string;
}

export interface RegisterFieldErrors {
  name?: string;
  email?: string;
  password?: string;
}

export function isValidEmail(value: string): boolean {
  return EMAIL_REGEX.test(value.trim());
}

export function validateLoginForm(
  email: string,
  password: string,
): LoginFieldErrors {
  const errors: LoginFieldErrors = {};
  if (!isValidEmail(email)) {
    errors.email = 'Valid email is required';
  }
  if (password.length === 0) {
    errors.password = 'Password is required';
  }
  return errors;
}

export function validateRegisterForm(
  name: string,
  email: string,
  password: string,
): RegisterFieldErrors {
  const errors: RegisterFieldErrors = {};
  if (name.trim().length === 0) {
    errors.name = 'Name is required';
  }
  if (!isValidEmail(email)) {
    errors.email = 'Valid email is required';
  }
  if (password.length < 8) {
    errors.password = 'Password must be at least 8 characters long';
  }
  return errors;
}

const DIGITS_ONLY_REGEX = /^\d+$/;

export function parseBookingQuantity(
  rawValue: string,
  seatsAvailable: number,
): number | null {
  const trimmed = rawValue.trim();
  if (!DIGITS_ONLY_REGEX.test(trimmed)) {
    return null;
  }

  const quantity = Number(trimmed);
  if (
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    quantity > seatsAvailable
  ) {
    return null;
  }

  return quantity;
}
