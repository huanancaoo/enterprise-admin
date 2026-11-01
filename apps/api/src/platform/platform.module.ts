import { Module, type DynamicModule } from '@nestjs/common';
import {
  PLATFORM_DEPLOYMENT_SUMMARY,
  type DeploymentSummary,
} from '../config/deployment-summary';
import { PlatformAccessModule } from './platform-access.module';
import { PlatformOrganizations } from './organizations/platform-organizations';
import { PlatformOrganizationsController } from './organizations/platform-organizations.controller';
import { PlatformSettings } from './settings/platform-settings';
import { PlatformSettingsController } from './settings/platform-settings.controller';
import { PlatformStoragePolicyService } from './organizations/platform-storage-policy';
import { PlatformStoragePolicyController } from './organizations/platform-storage-policy.controller';
import { PlatformUsers } from './users/platform-users';
import { PlatformUsersController } from './users/platform-users.controller';
import { PlatformController } from './platform.controller';
import { PlatformSystemModule } from './system/platform-system.module';
import { PlatformAudit } from './audit/platform-audit';
import { PlatformAuditController } from './audit/platform-audit.controller';
import {
  PLATFORM_PASSWORD_RESET_REDIRECT,
  PlatformIdentityManagement,
} from './users/platform-identity-management';
import { PlatformIdentityManagementController } from './users/platform-identity-management.controller';

@Module({
  imports: [PlatformAccessModule, PlatformSystemModule],
  controllers: [
    PlatformController,
    PlatformOrganizationsController,
    PlatformUsersController,
    PlatformAuditController,
    PlatformSettingsController,
    PlatformStoragePolicyController,
    PlatformIdentityManagementController,
  ],
  exports: [
    PlatformUsers,
    PlatformOrganizations,
    PlatformIdentityManagement,
    PlatformAudit,
  ],
  providers: [
    PlatformOrganizations,
    PlatformUsers,
    PlatformAudit,
    PlatformSettings,
    PlatformStoragePolicyService,
    PlatformIdentityManagement,
  ],
})
export class PlatformModule {
  static forRoot(
    deployment: DeploymentSummary,
    passwordResetRedirect: string,
  ): DynamicModule {
    return {
      module: PlatformModule,
      providers: [
        { provide: PLATFORM_DEPLOYMENT_SUMMARY, useValue: deployment },
        {
          provide: PLATFORM_PASSWORD_RESET_REDIRECT,
          useValue: passwordResetRedirect,
        },
      ],
    };
  }
}
