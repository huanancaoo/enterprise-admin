import { Module } from '@nestjs/common';
import { PlatformAccessModule } from '../platform/platform-access.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { AnnouncementMedia } from './announcement-media';
import { Announcements } from './announcements';
import { PlatformAnnouncementInboxController } from './platform-announcement-inbox.controller';
import { PlatformAnnouncementsController } from './platform-announcements.controller';
import { TenantAnnouncementsController } from './tenant-announcements.controller';

@Module({
  imports: [TenancyModule, PlatformAccessModule],
  controllers: [
    PlatformAnnouncementsController,
    PlatformAnnouncementInboxController,
    TenantAnnouncementsController,
  ],
  providers: [Announcements, AnnouncementMedia],
})
export class AnnouncementsModule {}
