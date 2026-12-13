import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../api.service';
import { PAY_LABEL, errorText, kilo, parseAmount, plain, toman } from '../format';
import { formatJalali, tehranToday } from '../jalali';
import { JalaliField } from '../jalali-field';
import type { Account, Contact, Load, Sale } from '../models';
import { PrintService } from '../print.service';
import { ToastService } from '../toast.service';

@Component({
  selector: 'app-sales',
  imports: [JalaliField],
  template: `
    <header class="page-head">
      <div>
        <h1>فروش پای بار</h1>
        <p class="lede">بار، مشتری، وزن و فی. مبلغ خودش حساب می‌شود.</p>
      </div>
    </header>
    <div class="pos">
      <div>
        <h2 style="margin-bottom:8px">بار فعال</h2>
        <div class="picks">
          @for (load of loads(); track load.id) {
            <button type="button" class="pick" [class.on]="loadId() === load.id" (click)="choose(load)">
              <strong><i [style.background]="load.product.color"></i> {{ load.product.name }}</strong>
              <span class="muted">{{ load.owner?.name || 'بدون صاحب' }}</span>
              <span>مانده {{ kilo(load.remainingWeight) }} کیلو · {{ plain(load.remainingCrates) }} جعبه</span>
            </button>
          } @empty { <p class="empty">بار فعالی برای فروش نیست.</p> }
        </div>
      </div>
      <form class="card grid" (submit)="save($event)">
        <label class="field"><span>تاریخ</span><app-jalali-field [value]="date()" (valueChange)="date.set($event)" /></label>
        <div>
          <span class="field"><span>مشتری</span></span>
          <div class="chips" style="margin-top:8px">
            <button type="button" class="chip" [class.on]="!customerId()" (click)="customerId.set('')">مشتری نقدی</button>
            @for (person of customers(); track person.id) {
              <button type="button" class="chip" [class.on]="customerId() === person.id" (click)="customerId.set(person.id)">{{ person.name }}</button>
            }
          </div>
        </div>
        <div class="grid grid-3">
          <label class="field"><span>جعبه</span><input [value]="crates()" (input)="crates.set(text($event))" inputmode="numeric"></label>
          <label class="field"><span>وزن (کیلو)</span><input [value]="weight()" (input)="weight.set(text($event))" inputmode="decimal"></label>
          <label class="field"><span>فی هر کیلو</span><input [value]="price()" (input)="price.set(text($event))" inputmode="numeric"></label>
        </div>
        @if (selected(); as load) {
          @if (load.lastUnitPrice) { <p class="muted">آخرین فی این بار: {{ toman(load.lastUnitPrice) }} تومان</p> }
        }
        <div class="seg">
          @for (item of methods; track item.id) {
            <button type="button" [class.on]="method() === item.id" (click)="method.set(item.id)">{{ item.label }}</button>
          }
        </div>
        @if (method() === 'cash' || method() === 'partial') {
          <label class="field"><span>صندوق نقد</span>
            <select [value]="cashAccount()" (change)="cashAccount.set(val($event))">
              @for (account of cashAccounts(); track account.id) { <option [value]="account.id">{{ account.name }}</option> }
            </select>
          </label>
        }
        @if (method() === 'card' || method() === 'partial') {
          <label class="field"><span>حساب کارتخوان / بانک</span>
            <select [value]="cardAccount()" (change)="cardAccount.set(val($event))">
              @for (account of bankAccounts(); track account.id) { <option [value]="account.id">{{ account.name }}</option> }
            </select>
          </label>
        }
        @if (method() === 'partial') {
          <div class="grid grid-3">
            <label class="field"><span>نقد</span><input [value]="cashPart()" (input)="cashPart.set(text($event))" inputmode="numeric"></label>
            <label class="field"><span>کارتخوان</span><input [value]="cardPart()" (input)="cardPart.set(text($event))" inputmode="numeric"></label>
            <label class="field"><span>نسیه</span><input [value]="creditPart()" (input)="creditPart.set(text($event))" inputmode="numeric"></label>
          </div>
          <p class="muted">اختلاف تا مبلغ فاکتور: {{ toman(remainder()) }} تومان</p>
        }
        <div class="total-bar">
          <div><span>مبلغ فاکتور</span><b>{{ toman(total()) }} تومان</b></div>
          <button class="btn btn-primary" type="submit" [disabled]="saving()">ثبت فروش</button>
        </div>
      </form>
    </div>
    <article class="card" style="margin-top:16px">
      <h2>فروش‌های امروز</h2>
      @for (sale of todaySales(); track sale.id) {
        <div class="row">
          <span>{{ sale.productName }} · {{ sale.customerName }} · {{ pay[sale.payMethod] }} · {{ kilo(sale.weight) }} کیلو</span>
          <span class="actions">
            <b>{{ toman(sale.total) }}</b>
            <button type="button" class="btn" (click)="reprint(sale.id)">فاکتور</button>
            <button type="button" class="btn btn-danger" (click)="remove(sale)">حذف</button>
          </span>
        </div>
      } @empty { <p class="empty">امروز فروشی ثبت نشده.</p> }
    </article>
  `,
})
export class SalesPage {
  readonly loads = signal<Load[]>([]);
  readonly customers = signal<Contact[]>([]);
  readonly accounts = signal<Account[]>([]);
  readonly todaySales = signal<Sale[]>([]);
  readonly loadId = signal('');
  readonly customerId = signal('');
  readonly date = signal(tehranToday());
  readonly crates = signal('');
  readonly weight = signal('');
  readonly price = signal('');
  readonly method = signal<'cash' | 'card' | 'credit' | 'partial'>('cash');
  readonly cashAccount = signal('');
  readonly cardAccount = signal('');
  readonly cashPart = signal('');
  readonly cardPart = signal('');
  readonly creditPart = signal('');
  readonly saving = signal(false);
  readonly methods = [
    { id: 'cash' as const, label: 'نقدی' },
    { id: 'card' as const, label: 'کارتخوان' },
    { id: 'credit' as const, label: 'نسیه' },
    { id: 'partial' as const, label: 'ترکیبی' },
  ];
  readonly pay = PAY_LABEL;
  readonly toman = toman;
  readonly kilo = kilo;
  readonly plain = plain;
  readonly jalali = formatJalali;
  readonly selected = computed(() => this.loads().find((load) => load.id === this.loadId()) ?? null);
  readonly cashAccounts = computed(() => this.accounts().filter((account) => account.kind !== 'bank'));
  readonly bankAccounts = computed(() => this.accounts().filter((account) => account.kind === 'bank'));
  readonly total = computed(() => {
    const weight = parseAmount(this.weight()) ?? 0;
    const price = parseAmount(this.price()) ?? 0;
    return Math.round(weight * price);
  });
  readonly remainder = computed(() => {
    const cash = Math.round(parseAmount(this.cashPart()) ?? 0);
    const card = Math.round(parseAmount(this.cardPart()) ?? 0);
    const credit = Math.round(parseAmount(this.creditPart()) ?? 0);
    return this.total() - cash - card - credit;
  });
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private readonly print = inject(PrintService);
  private readonly route = inject(ActivatedRoute);

  constructor() {
    void this.load();
  }

  choose(load: Load): void {
    this.loadId.set(load.id);
    if (!this.price() && load.lastUnitPrice) this.price.set(String(load.lastUnitPrice));
  }

  text(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  val(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }

  async save(event: Event): Promise<void> {
    event.preventDefault();
    const weight = parseAmount(this.weight());
    const price = parseAmount(this.price());
    const crates = parseAmount(this.crates()) ?? 0;
    if (!this.loadId() || weight == null || price == null) {
      this.toast.error('بار، وزن و فی را وارد کنید');
      return;
    }
    if (this.method() === 'partial' && this.remainder() !== 0) {
      this.toast.error('جمع پرداخت ترکیبی با مبلغ فاکتور یکی نیست');
      return;
    }
    if ((this.method() === 'credit' || (this.method() === 'partial' && (parseAmount(this.creditPart()) ?? 0) > 0)) && !this.customerId()) {
      this.toast.error('برای نسیه مشتری را انتخاب کنید');
      return;
    }
    this.saving.set(true);
    try {
      const sale = await firstValueFrom(
        this.api.createSale({
          loadId: this.loadId(),
          customerId: this.customerId() || undefined,
          date: this.date(),
          crates: Math.round(crates),
          weight,
          unitPrice: Math.round(price),
          payMethod: this.method(),
          cashAmount: Math.round(parseAmount(this.cashPart()) ?? 0),
          cardAmount: Math.round(parseAmount(this.cardPart()) ?? 0),
          creditAmount: Math.round(parseAmount(this.creditPart()) ?? 0),
          cashAccountId: this.cashAccount() || undefined,
          cardAccountId: this.cardAccount() || undefined,
        }),
      );
      this.toast.show('فروش ثبت شد');
      this.weight.set('');
      this.crates.set('');
      this.print.openInvoice(await firstValueFrom(this.api.invoice(sale.id)));
      await this.refreshLists();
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

  async remove(sale: Sale): Promise<void> {
    if (!confirm(`فاکتور ${sale.invoiceNo} حذف شود؟`)) return;
    try {
      await firstValueFrom(this.api.removeSale(sale.id));
      this.toast.show('فروش حذف شد');
      await this.refreshLists();
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  private async load(): Promise<void> {
    try {
      const [loads, contacts, accounts] = await Promise.all([
        firstValueFrom(this.api.loads('active')),
        firstValueFrom(this.api.contacts('customer')),
        firstValueFrom(this.api.accounts()),
      ]);
      this.loads.set(loads);
      this.customers.set(contacts);
      this.accounts.set(accounts);
      this.cashAccount.set(accounts.find((account) => account.kind === 'cash_in')?.id ?? '');
      this.cardAccount.set(accounts.find((account) => account.kind === 'bank')?.id ?? '');
      const preset = this.route.snapshot.queryParamMap.get('load');
      const chosen = loads.find((load) => load.id === preset) ?? loads[0];
      if (chosen) this.choose(chosen);
      await this.refreshSales();
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  private async refreshLists(): Promise<void> {
    this.loads.set(await firstValueFrom(this.api.loads('active')));
    await this.refreshSales();
  }

  private async refreshSales(): Promise<void> {
    this.todaySales.set(await firstValueFrom(this.api.sales(tehranToday())));
  }
}
