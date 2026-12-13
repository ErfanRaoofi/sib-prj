import { Injectable, OnApplicationBootstrap } from "@nestjs/common";
import { addDays, tehranToday } from "./dates.js";
import type { CreateLoadDto, CreateSaleDto } from "./dto.js";
import { LoadsService } from "./loads.service.js";
import { PrismaService } from "./prisma.service.js";
import { SafiService } from "./safi.service.js";
import { SalesService } from "./sales.service.js";
import { wipe } from "./settings.service.js";
import { TreasuryService } from "./treasury.service.js";

@Injectable()
export class SeedService implements OnApplicationBootstrap {
  constructor(
    private readonly prisma: PrismaService,
    private readonly loads: LoadsService,
    private readonly sales: SalesService,
    private readonly safi: SafiService,
    private readonly treasury: TreasuryService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.prisma.$executeRaw`SELECT pg_advisory_lock(2140113)`;
    try {
      const count = await this.prisma.setting.count();
      if (count === 0) await this.seed();
    } finally {
      await this.prisma.$executeRaw`SELECT pg_advisory_unlock(2140113)`;
    }
  }

  async reset(): Promise<{ ok: true }> {
    await this.prisma.$transaction((tx) => wipe(tx));
    await this.seed();
    return { ok: true };
  }

  async seed(): Promise<void> {
    const today = tehranToday();
    const yesterday = addDays(today, -1);
    const minus2 = addDays(today, -2);
    const minus3 = addDays(today, -3);
    const minus4 = addDays(today, -4);
    const minus5 = addDays(today, -5);
    const minus10 = addDays(today, -10);
    const minus20 = addDays(today, -20);
    const plus4 = addDays(today, 4);
    const plus6 = addDays(today, 6);

    await this.prisma.setting.create({
      data: {
        id: 1,
        stallName: "حجره برادران احمدی",
        stallNumber: "۱۲۴",
        phone: "۰۲۱-۵۵۵۵۱۲۳۴",
        address: "میدان مرکزی میوه و تره‌بار",
        defaultCommission: 8,
        sampleData: true,
      },
    });

    const apple = await this.product("سیب دماوند", "#c23b3b", 1);
    const orange = await this.product("پرتقال تامسون", "#e07a1f", 2);
    const tomato = await this.product("گوجه‌فرنگی", "#d4533a", 3);
    const cucumber = await this.product("خیار گلخانه‌ای", "#2f8f4e", 4);
    const banana = await this.product("موز", "#e2b317", 5);
    const pomegranate = await this.product("انار ساوه", "#8e1e3a", 6);

    const reza = await this.person("حاج رضا محمدی", "۰۹۱۲۰۰۰۱۱۰۱", true, false, false);
    const north = await this.person("شرکت باغ‌های شمال", "۰۱۱۳۳۳۳۴۴۴۴", true, false, false);
    const kazemi = await this.person("مرتضی کاظمی", "۰۹۱۲۰۰۰۲۲۰۲", true, false, false);
    const greenhouse = await this.person("گلخانه سپید", "۰۹۳۵۰۰۰۳۳۰۳", true, false, false);
    const bananaCo = await this.person("بازرگانی موز آبی", "۰۲۱۸۸۸۸۷۷۷۷", true, false, false);
    const bahar = await this.person("سوپرمارکت بهار", "۰۲۱۶۶۶۶۵۵۵۵", false, true, false);
    const hosseini = await this.person("آقای حسینی", "۰۹۱۲۰۰۰۴۴۰۴", false, true, false);
    const restaurant = await this.person("رستوران سنتی نارون", "۰۲۱۷۷۷۷۶۶۶۶", false, true, false);
    const karaj = await this.person("بارفروشی کرج", "۰۲۶۳۲۲۲۱۱۰۰", false, true, false);
    const akbari = await this.person("خانم اکبری", "۰۹۱۲۰۰۰۵۵۰۵", false, true, false);
    const partner = await this.person("علی شریفی", "۰۹۱۲۰۰۰۶۶۰۶", false, false, true);

    const inside = await this.account("صندوق داخل", "cash_in", 1, 250_000_000, today);
    const outside = await this.account("صندوق بیرون", "cash_out", 2, 40_000_000, today);
    const bank = await this.account("حساب بانکی", "bank", 3, 400_000_000, today);
    const petty = await this.account("تنخواه", "petty", 4, 8_000_000, today);

    const appleLoad = await this.loads.create(
      load("consignment", apple, reza, minus3, {
        crateCount: 120,
        netWeight: 2400,
        commissionRate: 8,
        freight: 2_400_000,
        unloading: 480_000,
        scaleFee: 160_000,
        tip: 200_000,
        advance: 8_000_000,
        accountId: inside,
        plate: "۱۲ب۳۴۵-۶۷",
      }),
    );
    const orangeLoad = await this.loads.create(
      load("consignment", orange, north, yesterday, {
        crateCount: 80,
        netWeight: 1600,
        commissionRate: 7,
        freight: 1_800_000,
        unloading: 350_000,
        scaleFee: 120_000,
        tip: 150_000,
        plate: "۲۲ج۸۱۲-۱۰",
      }),
    );
    const tomatoLoad = await this.loads.create(
      load("purchase", tomato, kazemi, today, {
        crateCount: 50,
        netWeight: 1000,
        purchasePrice: 18_500,
        payNow: true,
        accountId: inside,
        freight: 900_000,
        unloading: 250_000,
        scaleFee: 80_000,
        tip: 100_000,
        plate: "۳۳د۲۱۰-۴۴",
      }),
    );
    const cucumberLoad = await this.loads.create(
      load("partnership", cucumber, greenhouse, minus2, {
        partnerId: partner,
        partnerShare: 40,
        crateCount: 60,
        netWeight: 900,
        commissionRate: 6,
        freight: 700_000,
        unloading: 200_000,
        scaleFee: 60_000,
        tip: 80_000,
        advance: 2_000_000,
        accountId: inside,
        plate: "۴۴س۹۰۱-۱۲",
      }),
    );
    const bananaLoad = await this.loads.create(
      load("consignment", banana, bananaCo, minus5, {
        crateCount: 40,
        netWeight: 800,
        commissionRate: 8,
        freight: 1_500_000,
        unloading: 300_000,
        scaleFee: 100_000,
        tip: 150_000,
        plate: "۵۵ط۴۴۰-۱۸",
      }),
    );
    const pomegranateLoad = await this.loads.create(
      load("consignment", pomegranate, reza, minus5, {
        crateCount: 30,
        netWeight: 600,
        commissionRate: 8,
        freight: 400_000,
        unloading: 120_000,
        scaleFee: 40_000,
        tip: 50_000,
        plate: "۶۶ی۱۱۲-۰۹",
      }),
    );

    await this.sale(appleLoad.id, bahar, minus2, 20, 400, 45_000, "cash", { cashAccountId: inside });
    await this.sale(appleLoad.id, hosseini, yesterday, 15, 300, 46_000, "partial", {
      cashAmount: 8_000_000,
      creditAmount: 5_800_000,
      cashAccountId: inside,
    });
    await this.sale(appleLoad.id, akbari, today, 10, 210, 47_000, "card", { cardAccountId: bank });
    await this.sale(appleLoad.id, null, today, 8, 160, 45_500, "cash", { cashAccountId: inside });

    await this.sale(orangeLoad.id, restaurant, today, 12, 240, 32_000, "card", { cardAccountId: bank });
    await this.sale(orangeLoad.id, karaj, today, 10, 200, 31_500, "credit");

    await this.sale(tomatoLoad.id, null, today, 8, 160, 25_000, "cash", { cashAccountId: outside });

    await this.sale(cucumberLoad.id, bahar, yesterday, 10, 150, 28_000, "cash", { cashAccountId: inside });
    await this.sale(cucumberLoad.id, hosseini, today, 8, 120, 29_000, "partial", {
      cashAmount: 1_000_000,
      cardAmount: 2_000_000,
      creditAmount: 480_000,
      cashAccountId: inside,
      cardAccountId: bank,
    });

    await this.sale(bananaLoad.id, bahar, minus4, 20, 400, 64_000, "cash", { cashAccountId: inside });
    await this.sale(bananaLoad.id, restaurant, minus3, 20, 400, 63_000, "card", { cardAccountId: bank });
    await this.loads.close(bananaLoad.id, { weightLoss: 0, date: minus3 });
    await this.safi.settle(bananaLoad.id, { accountId: bank, date: yesterday });

    await this.sale(pomegranateLoad.id, akbari, minus4, 10, 180, 55_000, "cash", { cashAccountId: inside });
    await this.loads.carry(pomegranateLoad.id, { weightLoss: 6, date: yesterday });

    await this.treasury.transfer({
      fromId: inside,
      toId: outside,
      amount: 5_000_000,
      date: yesterday,
      description: "انتقال وجه به صندوق بیرون",
    });
    await this.treasury.move({
      accountId: petty,
      direction: "out",
      amount: 350_000,
      date: today,
      description: "چای و صبحانه کارگران",
    });

    await this.cheque("in", hosseini, 12_000_000, plus4, "۱۴۵۸۲۳", "ملت");
    await this.cheque("in", restaurant, 8_500_000, yesterday, "۱۴۵۹۹۰", "صادرات");
    await this.cheque("out", reza, 15_000_000, plus6, "۲۲۰۱۴۵", "ملت", inside);
    const cleared = await this.cheque("in", bahar, 6_000_000, minus10, "۱۴۴۱۰۰", "ملت", bank);
    await this.treasury.setChequeStatus(cleared, { status: "cleared", accountId: bank, date: minus10 });
    const bounced = await this.cheque("in", akbari, 2_000_000, minus20, "۱۳۹۹۰۰", "پارسیان");
    await this.treasury.setChequeStatus(bounced, { status: "bounced" });
  }

  private async product(name: string, color: string, sortOrder: number): Promise<string> {
    const row = await this.prisma.product.create({ data: { name, color, sortOrder, active: true } });
    return row.id;
  }

  private async person(
    name: string,
    phone: string,
    isOwner: boolean,
    isCustomer: boolean,
    isPartner: boolean,
  ): Promise<string> {
    const row = await this.prisma.contact.create({
      data: { name, phone, isOwner, isCustomer, isPartner },
    });
    return row.id;
  }

  private async account(
    name: string,
    kind: string,
    sortOrder: number,
    opening: number,
    date: string,
  ): Promise<string> {
    const row = await this.prisma.account.create({ data: { name, kind, sortOrder } });
    await this.prisma.txn.create({
      data: {
        accountId: row.id,
        amount: opening,
        date,
        kind: "opening",
        description: "مانده اول دوره",
        refType: "opening",
        refId: "",
      },
    });
    return row.id;
  }

  private sale(
    loadId: string,
    customerId: string | null,
    date: string,
    crates: number,
    weight: number,
    unitPrice: number,
    payMethod: CreateSaleDto["payMethod"],
    extra: Partial<CreateSaleDto> = {},
  ) {
    return this.sales.create({
      loadId,
      customerId: customerId ?? undefined,
      date,
      crates,
      weight,
      unitPrice,
      payMethod,
      ...extra,
    });
  }

  private async cheque(
    direction: "in" | "out",
    contactId: string,
    amount: number,
    dueDate: string,
    number: string,
    bankName: string,
    accountId?: string,
  ): Promise<string> {
    const row = await this.treasury.createCheque({
      direction,
      contactId,
      amount,
      dueDate,
      number,
      bankName,
      accountId,
    });
    return row.id;
  }
}

function load(
  type: CreateLoadDto["type"],
  productId: string,
  ownerId: string,
  date: string,
  extra: Partial<CreateLoadDto>,
): CreateLoadDto {
  return {
    type,
    productId,
    ownerId,
    date,
    crateCount: extra.crateCount ?? 0,
    netWeight: extra.netWeight ?? 1,
    ...extra,
  };
}
