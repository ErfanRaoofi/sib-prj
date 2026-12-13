import { Module } from "@nestjs/common";
import { ContactsService } from "./contacts.service.js";
import { DashboardService } from "./dashboard.service.js";
import { LoadsService } from "./loads.service.js";
import { MarketController } from "./market.controller.js";
import { PrismaService } from "./prisma.service.js";
import { SafiService } from "./safi.service.js";
import { SalesService } from "./sales.service.js";
import { SeedService } from "./seed.service.js";
import { SettingsService } from "./settings.service.js";
import { TreasuryService } from "./treasury.service.js";

@Module({
  controllers: [MarketController],
  providers: [
    PrismaService,
    LoadsService,
    SalesService,
    SafiService,
    ContactsService,
    TreasuryService,
    DashboardService,
    SettingsService,
    SeedService,
  ],
})
export class AppModule {}
