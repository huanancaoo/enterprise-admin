import {
  createEmailConfig,
  readEmailEnvironment,
  type EmailConfig,
} from '../email/email-config';
import { readFilesConfig } from '../files/files-config';
import type { StorageConfig } from '../files/storage/storage';
import { readAuthConfig, type AuthConfig } from '../identity/auth-config';

export interface ApplicationConfig extends AuthConfig {
  email: EmailConfig;
  files?: StorageConfig;
}
export function readApplicationConfig(
  env: NodeJS.ProcessEnv,
): ApplicationConfig {
  const email = readEmailEnvironment(env);
  return {
    ...readAuthConfig(env),
    files: readFilesConfig(env),
    email: createEmailConfig(email),
  };
}
