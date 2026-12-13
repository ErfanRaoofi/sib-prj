import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../api.service';
import {
  PAY_LABEL,
  TYPE_LABEL,
  errorText,
  inputChecked,
  inputText,
  kilo,
  parseAmount,
  plain,
  toman,
} from '../format';
import { JalaliField } from '../jalali-field';
import { formatJalali, tehranToday } from '../jalali';
import type { Account, Contact, Dashboard, Load, Product, Safi, Sale } from '../models';
import { Pick, type PickItem } from '../pick';
import { PrintService } from '../print.service';
import { ToastService } from '../toast.service';

const PRODUCT_COLORS = ['#c23b3b', '#e07a1f', '#2f8f4e', '#2458a8', '#8e1e3a', '#0f7a4a'];

@Component({
  selector: 'app-workspace',
  imports: [Pick, JalaliField],
  template: `
    <h1 class="sr-only">میز کار روزانه</h1>
    @if (dash(); as board) {
      <section class="strip" aria-label="خلاصه امروز">
        <div class="strip-main">
          <span class="kicker">فروش امروز · {{ plain(board.sales.count) }} فاکتور</span>
          <strong>{{ toman(board.sales.total) }}</strong>
          <span class="hint">نقد {{ toman(board.sales.cash) }} · کارتخوان {{ toman(board.sales.card) }} · نسیه {{ toman(board.sales.credit) }}</span>
        </div>
        <div>
          <span class="kicker">موجودی صندوق</span>
          <strong>{{ toman(cashBalance()) }}</strong>
        </div>
        <div>
          <span class="kicker">بار فعال</span>
          <strong>{{ plain(board.active.count) }}</strong>
        </div>
        <div class="strip-actions">
          <button type="button" class="btn btn-primary" (click)="openLoadModal()">+ ثبت بار جدید</button>
          <button type="button" class="btn" (click)="openMoney()">دریافت / پرداخت</button>
        </div>
      </section>

      <div class="desk">
        <section class="load-list" aria-label="بارها">
          <div class="list-head">
            <div class="seg slim">
              <button type="button" [class.on]="loadFilter() === 'active'" (click)="loadFilter.set('active')">فعال {{ plain(activeLoads().length) }}</button>
              <button type="button" [class.on]="loadFilter() === 'done'" (click)="loadFilter.set('done')">تسویه‌شده {{ plain(doneLoads().length) }}</button>
            </div>
          </div>
          @for (load of visibleLoads(); track load.id) {
            <button type="button" class="load-card" [class.on]="selectedId() === load.id" (click)="select(load)">
              <i class="dot" [style.background]="load.product.color"></i>
              <span>
                <strong>{{ load.product.name }}</strong>
                <small>{{ who(load) }}</small>
              </span>
              <span class="load-meta">
                {{ plain(load.remainingCrates) }} جعبه
                <b>{{ kilo(load.remainingWeight) }} کیلو</b>
              </span>
            </button>
          } @empty {
            <p class="empty">{{ loadFilter() === 'active' ? 'بار فعالی نیست.' : 'بار تسویه‌شده‌ای نیست.' }}</p>
          }
        </section>

        <section class="panel" [class.open]="panelOpen()" #panelRoot aria-label="جزئیات بار">
          @if (selected(); as load) {
            <button type="button" class="btn panel-back" (click)="panelOpen.set(false)">بازگشت به بارها</button>
            <header class="panel-head">
              <div>
                <h2>{{ load.product.name }}</h2>
                <p class="hint">{{ who(load) }} · {{ typeLabel[load.type] }} · {{ jalali(load.date) }}</p>
                <p class="hint">مانده {{ plain(load.remainingCrates) }} جعبه · {{ kilo(load.remainingWeight) }} کیلو</p>
              </div>
              @if (load.settled) { <span class="badge badge-slate">تسویه‌شده</span> }
            </header>
            <div class="seg slim">
              <button type="button" [class.on]="panelTab() === 'sale'" (click)="panelTab.set('sale')">فروش سریع</button>
              <button type="button" [class.on]="panelTab() === 'safi'" (click)="panelTab.set('safi')">{{ load.type === 'purchase' ? 'بستن بار' : 'صافی و تسویه' }}</button>
            </div>

            @if (panelTab() === 'sale') {
              @if (load.status === 'active') {
                <form class="sale-form" (submit)="saveSale($event)">
                  <div class="customer-row">
                    <button type="button" class="chip" [class.on]="!customerId()" (click)="clearCustomer()">مشتری نقدی</button>
                    <app-pick
                      [items]="customerItems()"
                      [value]="customerId()"
                      placeholder="جستجوی مشتری"
                      [creatable]="true"
                      (picked)="customerId.set($event)"
                      (create)="createCustomer($event)"
                    />
                  </div>
                  <div class="sale-line">
                    <label class="field"><span>تعداد جعبه</span><input [value]="crates()" (input)="crates.set(text($event))" inputmode="numeric" autocomplete="off"></label>
                    <label class="field"><span>وزن (کیلو)</span><input [value]="weight()" (input)="weight.set(text($event))" inputmode="decimal" autocomplete="off"></label>
                    <label class="field"><span>فی (تومان)</span><input [value]="price()" (input)="price.set(text($event))" inputmode="numeric" autocomplete="off"></label>
                    <div class="seg">
                      @for (item of methods; track item.id) {
                        <button type="button" [class.on]="method() === item.id" (click)="method.set(item.id)">{{ item.label }}</button>
                      }
                    </div>
                    <button class="btn btn-primary" type="submit" [disabled]="saving()">ثبت فروش · {{ toman(saleTotal()) }}</button>
                  </div>
                  @if (load.lastUnitPrice) { <p class="hint">آخرین فی این بار: {{ toman(load.lastUnitPrice) }} تومان</p> }
                  @if (method() === 'partial') {
                    <div class="split-row">
                      <label class="field"><span>نقد</span><input [value]="cashPart()" (input)="cashPart.set(text($event))" inputmode="numeric"></label>
                      <label class="field"><span>کارتخوان</span><input [value]="cardPart()" (input)="cardPart.set(text($event))" inputmode="numeric"></label>
                      <label class="field"><span>نسیه</span><input [value]="creditPart()" (input)="creditPart.set(text($event))" inputmode="numeric"></label>
                    </div>
                    <p class="hint">اختلاف تا مبلغ فاکتور: {{ toman(remainder()) }} تومان</p>
                  }
                </form>
              } @else {
                <p class="empty">این بار بسته شده و فروش جدید نمی‌پذیرد.</p>
              }
              <div class="panel-scroll">
                <h3>فروش‌های این بار</h3>
                @for (sale of loadSales(); track sale.id) {
                  <div class="sale-row">
                    <div class="who">
                      <strong>{{ sale.customerName }}</strong>
                      <small>{{ plain(sale.crates) }} جعبه · {{ kilo(sale.weight) }} کیلو · {{ pay[sale.payMethod] }}</small>
                    </div>
                    <b class="money">{{ toman(sale.total) }}</b>
                    <div class="sale-actions">
                      <button type="button" class="icon-btn" aria-label="چاپ فاکتور" title="چاپ" (click)="reprint(sale.id)">
                        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M6 9V3h12v6h2a2 2 0 0 1 2 2v6h-4v4H6v-4H2v-6a2 2 0 0 1 2-2zm2-4v4h8V5zM8 17h8v4H8z"/></svg>
                      </button>
                      @if (load.status === 'active') {
                        <button type="button" class="btn" (click)="removeSale(sale)">حذف</button>
                      }
                    </div>
                  </div>
                } @empty { <p class="empty">برای این بار هنوز فروشی در فهرست اخیر نیست.</p> }
              </div>
            } @else {
              <div class="panel-scroll stack">
                @if (safiDoc(); as doc) {
                  @if (!doc.applicable) {
                    <p>برای خرید قطعی برگ صافی صادر نمی‌شود.</p>
                    <article class="block">
                      <span>سود تقریبی فروش‌رفته</span>
                      <b>{{ toman(load.purchaseProfit ?? 0) }}</b>
                      <p class="hint">فقط حجره. روی فاکتور مشتری نمی‌آید. فی خرید {{ toman(load.purchasePrice) }}</p>
                    </article>
                  } @else {
                    <div class="blocks">
                      <article class="block">
                        <span>جمع فروش</span>
                        <b>{{ toman(doc.gross) }}</b>
                        <p class="hint">{{ plain(doc.sales.length) }} فاکتور</p>
                      </article>
                      <article class="block">
                        <span>کسورات و کارمزد</span>
                        <b>{{ toman(deductions(doc)) }}</b>
                        <p class="hint">کارمزد {{ toman(doc.commission) }} · هزینه {{ toman(doc.costs) }} · مساعده {{ toman(doc.advance) }}</p>
                        @if (doc.partnerShareAmount != null) {
                          <p class="hint">سهم شریک {{ plain(doc.partnerShare) }}٪: {{ toman(doc.partnerShareAmount) }}</p>
                        }
                      </article>
                      <article class="block block-strong">
                        <span>مبلغ صافی قابل پرداخت</span>
                        <b>{{ toman(doc.payable) }}</b>
                        <p class="hint">مانده {{ toman(doc.remaining) }} · پرداخت‌شده {{ toman(doc.paidOut) }}</p>
                      </article>
                    </div>
                    <div class="actions">
                      <button type="button" class="btn btn-primary" (click)="print.openSafi(doc)">چاپ برگ صافی</button>
                      <button type="button" class="btn" (click)="copySms(doc.sms)">کپی متن پیامک</button>
                    </div>
                    @if (doc.remaining > 0) {
                      <div class="pay-row">
                        <label class="field"><span>مبلغ پرداخت از صندوق</span><input [value]="settleAmount()" (input)="settleAmount.set(text($event))" inputmode="numeric"></label>
                        <button type="button" class="btn btn-primary" [disabled]="saving()" (click)="paySafi()">پرداخت از صندوق</button>
                      </div>
                    }
                    @if (load.status === 'active') {
                      <div class="pay-row">
                        <label class="field"><span>مساعده</span><input [value]="advanceAmount()" (input)="advanceAmount.set(text($event))" inputmode="numeric" placeholder="مبلغ"></label>
                        <button type="button" class="btn" [disabled]="saving()" (click)="giveAdvance()">ثبت مساعده</button>
                      </div>
                    }
                  }
                } @else {
                  <p class="empty">در حال محاسبه…</p>
                }
                @if (load.status === 'active') {
                  <div class="fold" style="border-style:solid">
                    <h3>بار ناتمام</h3>
                    <div class="pay-row">
                      <label class="field"><span>افت وزن (کیلو)</span><input [value]="loss()" (input)="loss.set(text($event))" inputmode="decimal" placeholder="۰"></label>
                      <button type="button" class="btn" (click)="rollover('carry')">انتقال مانده</button>
                      <button type="button" class="btn" (click)="rollover('close')">بستن بار</button>
                    </div>
                    <button type="button" class="btn btn-danger" (click)="removeLoad()">حذف بار</button>
                  </div>
                }
              </div>
            }
          } @else {
            <p class="empty">یک بار را انتخاب کنید تا فروش یا صافی همین‌جا باز شود.</p>
          }
        </section>
      </div>
    } @else if (!failed()) {
      <p class="empty">در حال بارگذاری…</p>
    }

    @if (loadModal()) {
      <div class="scrim" (click)="loadModal.set(false)">
        <form class="modal wide stack" role="dialog" aria-modal="true" aria-labelledby="load-title" (click)="$event.stopPropagation()" (submit)="saveLoad($event)">
          <h2 id="load-title">ثبت بار جدید</h2>
          <label class="field"><span>صاحب بار</span>
            <app-pick [items]="ownerItems()" [value]="ownerId()" placeholder="جستجو یا افزودن" [creatable]="true" (picked)="ownerId.set($event)" (create)="createOwner($event)" />
          </label>
          <label class="field"><span>محصول</span>
            <app-pick [items]="productItems()" [value]="productId()" placeholder="جستجو یا افزودن" [creatable]="true" (picked)="productId.set($event)" (create)="createProduct($event)" />
          </label>
          <div class="pair">
            <label class="field"><span>تعداد جعبه</span><input [value]="loadCrates()" (input)="loadCrates.set(text($event))" inputmode="numeric" autocomplete="off"></label>
            <label class="field"><span>وزن کل (کیلو)</span><input [value]="loadWeight()" (input)="loadWeight.set(text($event))" inputmode="decimal" autocomplete="off"></label>
          </div>
          <div class="seg">
            <button type="button" [class.on]="loadType() === 'consignment'" (click)="loadType.set('consignment')">حق‌العملی</button>
            <button type="button" [class.on]="loadType() === 'purchase'" (click)="loadType.set('purchase')">خرید قطعی</button>
            <button type="button" [class.on]="loadType() === 'partnership'" (click)="loadType.set('partnership')">شراکتی</button>
          </div>
          @if (loadType() !== 'purchase') {
            <p class="hint">کارمزد پیش‌فرض حجره {{ plain(defaultCommission()) }}٪. تغییرش در جزئیات بیشتر است.</p>
          }
          @if (loadType() === 'partnership') {
            <div class="pair">
              <label class="field"><span>شریک</span>
                <app-pick [items]="partnerItems()" [value]="partnerId()" placeholder="جستجو یا افزودن" [creatable]="true" (picked)="partnerId.set($event)" (create)="createPartner($event)" />
              </label>
              <label class="field"><span>سهم شریک (٪)</span><input [value]="share()" (input)="share.set(text($event))" inputmode="decimal"></label>
            </div>
          }
          @if (loadType() === 'purchase') {
            <div class="pair">
              <label class="field"><span>قیمت خرید هر کیلو</span><input [value]="purchase()" (input)="purchase.set(text($event))" inputmode="numeric"></label>
              <label class="check"><input type="checkbox" [checked]="payNow()" (change)="payNow.set(checked($event))"> پرداخت از صندوق</label>
            </div>
          }
          <details class="fold">
            <summary>هزینه‌ها و جزئیات بیشتر (اختیاری)</summary>
            <div class="quad">
              <label class="field"><span>کرایه حمل</span><input [value]="freight()" (input)="freight.set(text($event))" inputmode="numeric" placeholder="۰"></label>
              <label class="field"><span>تخلیه</span><input [value]="unloading()" (input)="unloading.set(text($event))" inputmode="numeric" placeholder="۰"></label>
              <label class="field"><span>باسکول</span><input [value]="scaleFee()" (input)="scaleFee.set(text($event))" inputmode="numeric" placeholder="۰"></label>
              <label class="field"><span>انعام</span><input [value]="tip()" (input)="tip.set(text($event))" inputmode="numeric" placeholder="۰"></label>
            </div>
            @if (loadType() !== 'purchase') {
              <div class="pair">
                <label class="field"><span>درصد کارمزد</span><input [value]="commission()" (input)="commission.set(text($event))" inputmode="decimal"></label>
                <label class="field"><span>مساعده</span><input [value]="loadAdvance()" (input)="loadAdvance.set(text($event))" inputmode="numeric" placeholder="۰"></label>
              </div>
            }
            <div class="pair">
              <label class="field"><span>پلاک</span><input [value]="plate()" (input)="plate.set(text($event))"></label>
              <label class="field"><span>تاریخ</span><app-jalali-field [value]="loadDate()" (valueChange)="loadDate.set($event)" /></label>
            </div>
            <label class="field"><span>توضیحات</span><input [value]="loadNote()" (input)="loadNote.set(text($event))"></label>
          </details>
          <button class="btn btn-primary btn-block" type="submit" [disabled]="saving()">ثبت بار</button>
        </form>
      </div>
    }

    @if (moneyModal()) {
      <div class="scrim" (click)="moneyModal.set(false)">
        <form class="modal stack" role="dialog" aria-modal="true" aria-labelledby="money-title" (click)="$event.stopPropagation()" (submit)="saveMoney($event)">
          <h2 id="money-title">دریافت / پرداخت</h2>
          <div class="seg slim">
            <button type="button" [class.on]="moneyDir() === 'receipt'" (click)="moneyDir.set('receipt')">دریافت</button>
            <button type="button" [class.on]="moneyDir() === 'payment'" (click)="moneyDir.set('payment')">پرداخت</button>
          </div>
          <label class="field"><span>شخص</span>
            <app-pick [items]="personItems()" [value]="moneyPerson()" placeholder="جستجوی شخص" (picked)="moneyPerson.set($event)" />
          </label>
          <div class="pair">
            <label class="field"><span>مبلغ</span><input [value]="moneyAmount()" (input)="moneyAmount.set(text($event))" inputmode="numeric" autocomplete="off"></label>
            <label class="field"><span>صندوق / بانک</span>
              <select [value]="moneyAccount()" (change)="moneyAccount.set(text($event))">
                @for (account of accounts(); track account.id) {
                  <option [value]="account.id">{{ account.name }}</option>
                }
              </select>
            </label>
          </div>
          <label class="field"><span>توضیح (اختیاری)</span><input [value]="moneyNote()" (input)="moneyNote.set(text($event))"></label>
          <button class="btn btn-primary btn-block" type="submit" [disabled]="saving()">ثبت</button>
        </form>
      </div>
    }
  `,
})
export class WorkspacePage {
  readonly dash = signal<Dashboard | null>(null);
  readonly failed = signal(false);
  readonly loads = signal<Load[]>([]);
  readonly sales = signal<Sale[]>([]);
  readonly contacts = signal<Contact[]>([]);
  readonly products = signal<Product[]>([]);
  readonly accounts = signal<Account[]>([]);
  readonly safiDoc = signal<Safi | null>(null);
  readonly loadFilter = signal<'active' | 'done'>('active');
  readonly selectedId = signal('');
  readonly panelOpen = signal(false);
  readonly panelTab = signal<'sale' | 'safi'>('sale');
  readonly saving = signal(false);
  readonly defaultCommission = signal(8);

  readonly customerId = signal('');
  readonly crates = signal('');
  readonly weight = signal('');
  readonly price = signal('');
  readonly method = signal<'cash' | 'card' | 'credit' | 'partial'>('cash');
  readonly cashPart = signal('');
  readonly cardPart = signal('');
  readonly creditPart = signal('');
  readonly settleAmount = signal('');
  readonly advanceAmount = signal('');
  readonly loss = signal('');

  readonly loadModal = signal(false);
  readonly loadType = signal<'consignment' | 'purchase' | 'partnership'>('consignment');
  readonly ownerId = signal('');
  readonly productId = signal('');
  readonly partnerId = signal('');
  readonly loadCrates = signal('');
  readonly loadWeight = signal('');
  readonly share = signal('50');
  readonly purchase = signal('');
  readonly payNow = signal(true);
  readonly commission = signal('8');
  readonly freight = signal('');
  readonly unloading = signal('');
  readonly scaleFee = signal('');
  readonly tip = signal('');
  readonly loadAdvance = signal('');
  readonly plate = signal('');
  readonly loadDate = signal(tehranToday());
  readonly loadNote = signal('');

  readonly moneyModal = signal(false);
  readonly moneyDir = signal<'receipt' | 'payment'>('receipt');
  readonly moneyPerson = signal('');
  readonly moneyAmount = signal('');
  readonly moneyAccount = signal('');
  readonly moneyNote = signal('');

  readonly methods = [
    { id: 'cash' as const, label: 'نقد' },
    { id: 'card' as const, label: 'کارتخوان' },
    { id: 'credit' as const, label: 'نسیه' },
    { id: 'partial' as const, label: 'ترکیبی' },
  ];
  readonly typeLabel = TYPE_LABEL;
  readonly pay = PAY_LABEL;
  readonly toman = toman;
  readonly kilo = kilo;
  readonly plain = plain;
  readonly jalali = formatJalali;
  readonly text = inputText;
  readonly checked = inputChecked;
  readonly print = inject(PrintService);
  private readonly panelRoot = viewChild<ElementRef<HTMLElement>>('panelRoot');
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  readonly activeLoads = computed(() => this.loads().filter((load) => load.status === 'active'));
  readonly doneLoads = computed(() =>
    this.loads().filter((load) => load.settled || load.status === 'closed' || load.status === 'carried'),
  );
  readonly visibleLoads = computed(() => (this.loadFilter() === 'active' ? this.activeLoads() : this.doneLoads()));
  readonly selected = computed(() => this.loads().find((load) => load.id === this.selectedId()) ?? null);
  readonly loadSales = computed(() => this.sales().filter((sale) => sale.loadId === this.selectedId()));
  readonly cashBalance = computed(() =>
    (this.dash()?.accounts ?? []).filter((account) => account.kind !== 'bank').reduce((sum, account) => sum + account.balance, 0),
  );
  readonly saleTotal = computed(() => Math.round((parseAmount(this.weight()) ?? 0) * (parseAmount(this.price()) ?? 0)));
  readonly remainder = computed(() => {
    const cash = Math.round(parseAmount(this.cashPart()) ?? 0);
    const card = Math.round(parseAmount(this.cardPart()) ?? 0);
    const credit = Math.round(parseAmount(this.creditPart()) ?? 0);
    return this.saleTotal() - cash - card - credit;
  });
  readonly ownerItems = computed(() => this.toItems(this.contacts().filter((person) => person.isOwner)));
  readonly partnerItems = computed(() => this.toItems(this.contacts().filter((person) => person.isPartner)));
  readonly customerItems = computed(() => this.toItems(this.contacts().filter((person) => person.isCustomer)));
  readonly personItems = computed(() => this.toItems(this.contacts()));
  readonly productItems = computed<PickItem[]>(() =>
    this.products()
      .filter((product) => product.active)
      .map((product) => ({ id: product.id, name: product.name })),
  );

  constructor() {
    void this.bootstrap();
  }

  who(load: Load): string {
    return load.owner?.name || load.partner?.name || 'بدون صاحب';
  }

  deductions(doc: Safi): number {
    return doc.commission + doc.costs + doc.advance;
  }

  clearCustomer(): void {
    this.customerId.set('');
  }

  select(load: Load): void {
    this.selectedId.set(load.id);
    this.panelOpen.set(true);
    this.panelTab.set('sale');
    this.crates.set('');
    this.weight.set('');
    this.price.set(load.lastUnitPrice ? plain(load.lastUnitPrice) : '');
    this.loss.set('');
    void this.openSafi(load.id);
    setTimeout(() => this.panelRoot()?.nativeElement.scrollTo({ top: 0 }), 0);
  }

  openLoadModal(): void {
    this.loadType.set('consignment');
    this.ownerId.set('');
    this.productId.set('');
    this.partnerId.set('');
    this.loadCrates.set('');
    this.loadWeight.set('');
    this.share.set('50');
    this.purchase.set('');
    this.payNow.set(true);
    this.commission.set(String(this.defaultCommission()));
    this.freight.set('');
    this.unloading.set('');
    this.scaleFee.set('');
    this.tip.set('');
    this.loadAdvance.set('');
    this.plate.set('');
    this.loadDate.set(tehranToday());
    this.loadNote.set('');
    this.loadModal.set(true);
  }

  openMoney(): void {
    this.moneyDir.set('receipt');
    this.moneyPerson.set('');
    this.moneyAmount.set('');
    this.moneyNote.set('');
    this.moneyAccount.set(this.cashAccountId());
    this.moneyModal.set(true);
  }

  async saveSale(event: Event): Promise<void> {
    event.preventDefault();
    const load = this.selected();
    const weight = parseAmount(this.weight());
    const price = parseAmount(this.price());
    if (!load || weight == null || weight <= 0 || price == null) {
      this.toast.error('وزن و فی را وارد کنید');
      return;
    }
    if (this.method() === 'partial' && this.remainder() !== 0) {
      this.toast.error('جمع پرداخت ترکیبی با مبلغ فاکتور یکی نیست');
      return;
    }
    const credit = this.method() === 'credit' || (this.method() === 'partial' && (parseAmount(this.creditPart()) ?? 0) > 0);
    if (credit && !this.customerId()) {
      this.toast.error('برای نسیه مشتری را انتخاب کنید');
      return;
    }
    this.saving.set(true);
    try {
      await firstValueFrom(
        this.api.createSale({
          loadId: load.id,
          customerId: this.customerId() || undefined,
          date: tehranToday(),
          crates: Math.round(parseAmount(this.crates()) ?? 0),
          weight,
          unitPrice: Math.round(price),
          payMethod: this.method(),
          cashAmount: Math.round(parseAmount(this.cashPart()) ?? 0),
          cardAmount: Math.round(parseAmount(this.cardPart()) ?? 0),
          creditAmount: Math.round(parseAmount(this.creditPart()) ?? 0),
          cashAccountId: this.cashAccountId() || undefined,
          cardAccountId: this.bankAccountId() || undefined,
        }),
      );
      this.crates.set('');
      this.weight.set('');
      this.cashPart.set('');
      this.cardPart.set('');
      this.creditPart.set('');
      this.toast.show('فروش ثبت شد');
      await this.refreshCore();
    } catch (error) {
      this.toast.error(errorText(error));
    } finally {
      this.saving.set(false);
    }
  }

  async reprint(id: string): Promise<void> {
    try {
      this.print.openInvoice(await firstValueFrom(this.api.invoice(id)));
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  async removeSale(sale: Sale): Promise<void> {
    if (!confirm(`فاکتور ${sale.invoiceNo} حذف شود؟`)) return;
    try {
      await firstValueFrom(this.api.removeSale(sale.id));
      this.toast.show('فروش حذف شد');
      await this.refreshCore();
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  async copySms(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.toast.show('متن پیامک صافی کپی شد');
    } catch {
      this.toast.error('کپی متن پیامک ممکن نشد');
    }
  }

  async paySafi(): Promise<void> {
    const doc = this.safiDoc();
    const amount = parseAmount(this.settleAmount());
    const accountId = this.cashAccountId();
    if (!doc || !amount || !accountId) {
      this.toast.error('مبلغ و صندوق را مشخص کنید');
      return;
    }
    this.saving.set(true);
    try {
      this.safiDoc.set(
        await firstValueFrom(
          this.api.settle(doc.load.id, { accountId, date: tehranToday(), amount: Math.round(amount) }),
        ),
      );
      this.toast.show('پرداخت صافی ثبت شد');
      await this.refreshCore();
    } catch (error) {
      this.toast.error(errorText(error));
    } finally {
      this.saving.set(false);
    }
  }

  async giveAdvance(): Promise<void> {
    const load = this.selected();
    const amount = parseAmount(this.advanceAmount());
    const accountId = this.cashAccountId();
    if (!load || !amount || !accountId) {
      this.toast.error('مبلغ مساعده را وارد کنید');
      return;
    }
    this.saving.set(true);
    try {
      await firstValueFrom(this.api.advance(load.id, { amount: Math.round(amount), accountId, date: tehranToday() }));
      this.advanceAmount.set('');
      this.toast.show('مساعده ثبت شد');
      await this.refreshCore();
    } catch (error) {
      this.toast.error(errorText(error));
    } finally {
      this.saving.set(false);
    }
  }

  async rollover(kind: 'close' | 'carry'): Promise<void> {
    const load = this.selected();
    if (!load) return;
    const question = kind === 'carry' ? 'مانده این بار به بار جدید منتقل شود؟' : 'این بار بسته و مانده‌اش صفر شود؟';
    if (!confirm(question)) return;
    const weightLoss = parseAmount(this.loss()) ?? 0;
    try {
      const updated =
        kind === 'close'
          ? await firstValueFrom(this.api.closeLoad(load.id, { weightLoss, date: tehranToday() }))
          : await firstValueFrom(this.api.carryLoad(load.id, { weightLoss, date: tehranToday() }));
      this.toast.show(kind === 'close' ? 'بار بسته شد' : 'مانده به بار جدید منتقل شد');
      await this.refreshCore();
      this.selectedId.set(updated.id);
      this.panelTab.set('safi');
      this.panelOpen.set(true);
      if (updated.status !== 'active') this.loadFilter.set('done');
      await this.openSafi(updated.id);
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  async removeLoad(): Promise<void> {
    const load = this.selected();
    if (!load || !confirm('این بار حذف شود؟')) return;
    try {
      await firstValueFrom(this.api.removeLoad(load.id));
      this.selectedId.set('');
      this.safiDoc.set(null);
      this.panelOpen.set(false);
      this.toast.show('بار حذف شد');
      await this.refreshCore();
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  async saveLoad(event: Event): Promise<void> {
    event.preventDefault();
    const weight = parseAmount(this.loadWeight());
    const crates = parseAmount(this.loadCrates());
    if (!this.productId() || weight == null || weight <= 0 || crates == null) {
      this.toast.error('محصول، تعداد جعبه و وزن را وارد کنید');
      return;
    }
    if ((this.loadType() === 'consignment' || this.loadType() === 'purchase') && !this.ownerId()) {
      this.toast.error('صاحب بار را انتخاب کنید');
      return;
    }
    if (this.loadType() === 'partnership' && !this.partnerId()) {
      this.toast.error('شریک را انتخاب کنید');
      return;
    }
    if (this.loadType() === 'purchase' && !(parseAmount(this.purchase()) ?? 0)) {
      this.toast.error('قیمت خرید هر کیلو را وارد کنید');
      return;
    }
    this.saving.set(true);
    try {
      const load = await firstValueFrom(
        this.api.createLoad({
          type: this.loadType(),
          productId: this.productId(),
          ownerId: this.ownerId() || undefined,
          partnerId: this.loadType() === 'partnership' ? this.partnerId() || undefined : undefined,
          partnerShare: this.loadType() === 'partnership' ? parseAmount(this.share()) ?? 0 : 0,
          commissionRate: this.loadType() === 'purchase' ? 0 : parseAmount(this.commission()) ?? 0,
          crateCount: Math.round(crates),
          netWeight: weight,
          freight: Math.round(parseAmount(this.freight()) ?? 0),
          unloading: Math.round(parseAmount(this.unloading()) ?? 0),
          scaleFee: Math.round(parseAmount(this.scaleFee()) ?? 0),
          tip: Math.round(parseAmount(this.tip()) ?? 0),
          advance: this.loadType() === 'purchase' ? 0 : Math.round(parseAmount(this.loadAdvance()) ?? 0),
          purchasePrice: this.loadType() === 'purchase' ? Math.round(parseAmount(this.purchase()) ?? 0) : 0,
          payNow: this.payNow(),
          plate: this.plate(),
          date: this.loadDate(),
          note: this.loadNote(),
        }),
      );
      this.loadModal.set(false);
      this.toast.show('بار ثبت شد');
      await this.refreshCore();
      this.loadFilter.set('active');
      this.select(load);
    } catch (error) {
      this.toast.error(errorText(error));
    } finally {
      this.saving.set(false);
    }
  }

  async saveMoney(event: Event): Promise<void> {
    event.preventDefault();
    const amount = parseAmount(this.moneyAmount());
    if (!this.moneyPerson() || !amount || !this.moneyAccount()) {
      this.toast.error('شخص، مبلغ و صندوق را وارد کنید');
      return;
    }
    this.saving.set(true);
    try {
      await firstValueFrom(
        this.api.ledgerMove(this.moneyPerson(), {
          direction: this.moneyDir(),
          amount: Math.round(amount),
          accountId: this.moneyAccount(),
          date: tehranToday(),
          description: this.moneyNote(),
        }),
      );
      this.moneyModal.set(false);
      this.toast.show('سند ثبت شد');
      await this.refreshCore();
    } catch (error) {
      this.toast.error(errorText(error));
    } finally {
      this.saving.set(false);
    }
  }

  async createOwner(name: string): Promise<void> {
    const person = await this.createPerson(name, true, false, false);
    if (person) this.ownerId.set(person.id);
  }

  async createPartner(name: string): Promise<void> {
    const person = await this.createPerson(name, false, false, true);
    if (person) this.partnerId.set(person.id);
  }

  async createCustomer(name: string): Promise<void> {
    const person = await this.createPerson(name, false, true, false);
    if (person) this.customerId.set(person.id);
  }

  async createProduct(name: string): Promise<void> {
    try {
      const product = await firstValueFrom(
        this.api.createProduct({
          name,
          color: PRODUCT_COLORS[this.products().length % PRODUCT_COLORS.length],
          active: true,
        }),
      );
      this.products.update((list) => [...list, product]);
      this.productId.set(product.id);
      this.toast.show('محصول اضافه شد');
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  private async createPerson(
    name: string,
    isOwner: boolean,
    isCustomer: boolean,
    isPartner: boolean,
  ): Promise<Contact | null> {
    try {
      const person = await firstValueFrom(this.api.createContact({ name, phone: '', isOwner, isCustomer, isPartner }));
      this.contacts.update((list) => [...list, person].sort((a, b) => a.name.localeCompare(b.name, 'fa')));
      this.toast.show('شخص اضافه شد');
      return person;
    } catch (error) {
      this.toast.error(errorText(error));
      return null;
    }
  }

  private toItems(people: Contact[]): PickItem[] {
    return people.map((person) => ({ id: person.id, name: person.name, hint: person.phone || undefined }));
  }

  private cashAccountId(): string {
    return this.accounts().find((account) => account.kind === 'cash_in')?.id ?? this.accounts()[0]?.id ?? '';
  }

  private bankAccountId(): string {
    return this.accounts().find((account) => account.kind === 'bank')?.id ?? '';
  }

  private async bootstrap(): Promise<void> {
    try {
      const [board, loads, sales, contacts, products, accounts, settings] = await Promise.all([
        firstValueFrom(this.api.dashboard()),
        firstValueFrom(this.api.loads()),
        firstValueFrom(this.api.sales()),
        firstValueFrom(this.api.contacts()),
        firstValueFrom(this.api.products()),
        firstValueFrom(this.api.accounts()),
        firstValueFrom(this.api.settings()),
      ]);
      this.dash.set(board);
      this.loads.set(loads);
      this.sales.set(sales);
      this.contacts.set(contacts.slice().sort((a, b) => a.name.localeCompare(b.name, 'fa')));
      this.products.set(products);
      this.accounts.set(accounts);
      this.defaultCommission.set(settings.defaultCommission);
      this.moneyAccount.set(accounts.find((account) => account.kind === 'cash_in')?.id ?? accounts[0]?.id ?? '');
      const first = loads.find((load) => load.status === 'active');
      if (first) {
        this.selectedId.set(first.id);
        this.price.set(first.lastUnitPrice ? plain(first.lastUnitPrice) : '');
        await this.openSafi(first.id);
      }
    } catch (error) {
      this.failed.set(true);
      this.toast.error(errorText(error));
    }
  }

  private async refreshCore(): Promise<void> {
    const [board, loads, sales] = await Promise.all([
      firstValueFrom(this.api.dashboard()),
      firstValueFrom(this.api.loads()),
      firstValueFrom(this.api.sales()),
    ]);
    this.dash.set(board);
    this.loads.set(loads);
    this.sales.set(sales);
    this.accounts.set(board.accounts);
    const id = this.selectedId();
    if (id && loads.some((load) => load.id === id)) await this.openSafi(id);
    else this.safiDoc.set(null);
  }

  private async openSafi(id: string): Promise<void> {
    try {
      const doc = await firstValueFrom(this.api.safi(id));
      this.safiDoc.set(doc);
      this.settleAmount.set(doc.remaining > 0 ? plain(doc.remaining) : '');
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }
}
