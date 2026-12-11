export interface AuthConfig {
  jwtSecret: string;
  jwtExpiresIn: string;
}

export interface SeedConfig {
  adminEmail: string;
  adminPassword: string;
}

function readRequiredEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value.trim();
}

export function getAuthConfig(): AuthConfig {
  return {
    jwtSecret: readRequiredEnv('JWT_SECRET'),
    jwtExpiresIn: readRequiredEnv('JWT_EXPIRES_IN'),
  };
}

export function getSeedConfig(): SeedConfig {
  return {
    adminEmail: readRequiredEnv('ADMIN_EMAIL').toLowerCase(),
    adminPassword: readRequiredEnv('ADMIN_PASSWORD'),
  };
}
