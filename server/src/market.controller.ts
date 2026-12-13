import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import { ContactsService } from "./contacts.service.js";
import { DashboardService } from "./dashboard.service.js";
import {
  AccountDto,
  AccountMoveDto,
  AdvanceDto,
  ChequeDto,
  ChequeStatusDto,
  ContactDto,
  CreateLoadDto,
  CreateSaleDto,
  LedgerMoveDto,
  ProductDto,
  SettingsDto,
  SettleDto,
  TransferDto,
  UpdateLoadDto,
  WeightActionDto,
} from "./dto.js";
import { assertId } from "./http.js";
import { LoadsService } from "./loads.service.js";
import { PrismaService } from "./prisma.service.js";
import { SafiService } from "./safi.service.js";
import { SalesService } from "./sales.service.js";
import { SeedService } from "./seed.service.js";
import { SettingsService } from "./settings.service.js";
import { TreasuryService } from "./treasury.service.js";

@Controller()
export class MarketController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dashboard: DashboardService,
    private readonly loads: LoadsService,
    private readonly sales: SalesService,
    private readonly safi: SafiService,
    private readonly contacts: ContactsService,
    private readonly treasury: TreasuryService,
    private readonly settings: SettingsService,
    private readonly seed: SeedService,
  ) {}

  @Get("health")
  async health() {
    await this.prisma.$queryRaw`SELECT 1`;
    return { ok: true };
  }

  @Get("dashboard")
  home() {
    return this.dashboard.today();
  }

  @Get("loads")
  loadsList(@Query("status") status?: string) {
    return this.loads.list(status);
  }

  @Post("loads")
  createLoad(@Body() dto: CreateLoadDto) {
    return this.loads.create(dto);
  }

  @Get("loads/:id")
  load(@Param("id") id: string) {
    assertId(id);
    return this.loads.get(id);
  }

  @Patch("loads/:id")
  updateLoad(@Param("id") id: string, @Body() dto: UpdateLoadDto) {
    assertId(id);
    return this.loads.update(id, dto);
  }

  @Delete("loads/:id")
  removeLoad(@Param("id") id: string) {
    assertId(id);
    return this.loads.remove(id);
  }

  @Post("loads/:id/advance")
  advance(@Param("id") id: string, @Body() dto: AdvanceDto) {
    assertId(id);
    return this.loads.advance(id, dto);
  }

  @Post("loads/:id/close")
  close(@Param("id") id: string, @Body() dto: WeightActionDto) {
    assertId(id);
    return this.loads.close(id, dto);
  }

  @Post("loads/:id/carry")
  carry(@Param("id") id: string, @Body() dto: WeightActionDto) {
    assertId(id);
    return this.loads.carry(id, dto);
  }

  @Get("loads/:id/safi")
  safiSheet(@Param("id") id: string) {
    assertId(id);
    return this.safi.statement(id);
  }

  @Post("loads/:id/settle")
  settle(@Param("id") id: string, @Body() dto: SettleDto) {
    assertId(id);
    return this.safi.settle(id, dto);
  }

  @Get("sales")
  salesList(@Query("date") date?: string) {
    return this.sales.list(date);
  }

  @Post("sales")
  createSale(@Body() dto: CreateSaleDto) {
    return this.sales.create(dto);
  }

  @Get("sales/:id")
  sale(@Param("id") id: string) {
    assertId(id);
    return this.sales.get(id);
  }

  @Get("sales/:id/invoice")
  invoice(@Param("id") id: string) {
    assertId(id);
    return this.sales.invoice(id);
  }

  @Delete("sales/:id")
  removeSale(@Param("id") id: string) {
    assertId(id);
    return this.sales.remove(id);
  }

  @Get("contacts")
  contactsList(@Query("role") role?: string) {
    return this.contacts.list(role);
  }

  @Post("contacts")
  createContact(@Body() dto: ContactDto) {
    return this.contacts.create(dto);
  }

  @Get("contacts/:id")
  contact(@Param("id") id: string) {
    assertId(id);
    return this.contacts.get(id);
  }

  @Patch("contacts/:id")
  updateContact(@Param("id") id: string, @Body() dto: ContactDto) {
    assertId(id);
    return this.contacts.update(id, dto);
  }

  @Post("contacts/:id/entries")
  move(@Param("id") id: string, @Body() dto: LedgerMoveDto) {
    assertId(id);
    return this.contacts.move(id, dto);
  }

  @Get("accounts")
  accounts() {
    return this.treasury.accounts();
  }

  @Post("accounts")
  createAccount(@Body() dto: AccountDto) {
    return this.treasury.createAccount(dto);
  }

  @Get("accounts/:id/txns")
  txns(@Param("id") id: string) {
    assertId(id);
    return this.treasury.txns(id);
  }

  @Post("transfers")
  transfer(@Body() dto: TransferDto) {
    return this.treasury.transfer(dto);
  }

  @Post("account-moves")
  accountMove(@Body() dto: AccountMoveDto) {
    return this.treasury.move(dto);
  }

  @Get("cheques")
  cheques() {
    return this.treasury.cheques();
  }

  @Post("cheques")
  createCheque(@Body() dto: ChequeDto) {
    return this.treasury.createCheque(dto);
  }

  @Patch("cheques/:id")
  chequeStatus(@Param("id") id: string, @Body() dto: ChequeStatusDto) {
    assertId(id);
    return this.treasury.setChequeStatus(id, dto);
  }

  @Get("settings")
  settingsGet() {
    return this.settings.get();
  }

  @Patch("settings")
  settingsUpdate(@Body() dto: SettingsDto) {
    return this.settings.update(dto);
  }

  @Get("products")
  products() {
    return this.settings.products();
  }

  @Post("products")
  createProduct(@Body() dto: ProductDto) {
    return this.settings.createProduct(dto);
  }

  @Patch("products/:id")
  updateProduct(@Param("id") id: string, @Body() dto: ProductDto) {
    assertId(id);
    return this.settings.updateProduct(id, dto);
  }

  @Delete("products/:id")
  removeProduct(@Param("id") id: string) {
    assertId(id);
    return this.settings.removeProduct(id);
  }

  @Get("backup")
  backup() {
    return this.settings.exportBackup();
  }

  @Post("backup/import")
  importBackup(@Body() body: unknown) {
    return this.settings.importBackup(body);
  }

  @Post("settings/clear-sample")
  clearSample() {
    return this.settings.clearSample();
  }

  @Post("settings/reset-sample")
  resetSample() {
    return this.seed.reset();
  }
}
