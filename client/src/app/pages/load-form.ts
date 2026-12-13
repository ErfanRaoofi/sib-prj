import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../api.service';
import { errorText, parseAmount } from '../format';
import { JalaliField } from '../jalali-field';
import { tehranToday } from '../jalali';
import type { Account, Contact, Product } from '../models';
import { ToastService } from '../toast.service';

@Component({
  selector: 'app-load-form',
  imports: [RouterLink, JalaliField],
  template: `
    <header class="page-head">
      <div>
        <h1>ثبت بار جدید</h1>
        <p class="lede">حق‌العملی، خرید قطعی یا شراکی.</p>
      </div>
      <a class="btn" routerLink="/loads">بازگشت</a>
    </header>
    <form class="card grid" (submit)="save($event)">
      <div class="seg">
        <button type="button" [class.on]="type() === 'consignment'" (click)="type.set('consignment')">حق‌العملی (امانی)</button>
        <button type="button" [class.on]="type() === 'purchase'" (click)="type.set('purchase')">خرید قطعی</button>
        <button type="button" [class.on]="type() === 'partnership'" (click)="type.set('partnership')">شراکتی</button>
      </div>
      <div class="grid grid-2">
        <label class="field"><span>کالا</span>
          <select [value]="productId()" (change)="productId.set(val($event))">
            @for (product of products(); track product.id) {
              <option [value]="product.id">{{ product.name }}</option>
            }
          </select>
        </label>
        <label class="field"><span>تاریخ ورود</span>
          <app-jalali-field [value]="date()" (valueChange)="date.set($event)" />
        </label>
        <label class="field"><span>صاحب بار</span>
          <select [value]="ownerId()" (change)="ownerId.set(val($event))">
            <option value="">انتخاب کنید</option>
            @for (person of owners(); track person.id) {
              <option [value]="person.id">{{ person.name }}</option>
            }
          </select>
        </label>
        @if (type() === 'partnership') {
          <label class="field"><span>شریک</span>
            <select [value]="partnerId()" (change)="partnerId.set(val($event))">
              <option value="">انتخاب کنید</option>
              @for (person of partners(); track person.id) {
                <option [value]="person.id">{{ person.name }}</option>
              }
            </select>
          </label>
          <label class="field"><span>سهم شریک (٪)</span><input [value]="share()" (input)="share.set(text($event))" inputmode="decimal"></label>
        }
        <label class="field"><span>تعداد جعبه</span><input [value]="crates()" (input)="crates.set(text($event))" inputmode="numeric"></label>
        <label class="field"><span>وزن خالص (کیلوگرم)</span><input [value]="weight()" (input)="weight.set(text($event))" inputmode="decimal"></label>
        @if (type() !== 'purchase') {
          <label class="field"><span>درصد کارمزد حجره</span><input [value]="commission()" (input)="commission.set(text($event))" inputmode="decimal"></label>
        } @else {
          <label class="field"><span>قیمت خرید هر کیلو (تومان)</span><input [value]="purchase()" (input)="purchase.set(text($event))" inputmode="numeric"></label>
        }
        <label class="field"><span>پلاک</span><input [value]="plate()" (input)="plate.set(text($event))"></label>
        <label class="field"><span>کرایه</span><input [value]="freight()" (input)="freight.set(text($event))" inputmode="numeric"></label>
        <label class="field"><span>تخلیه</span><input [value]="unloading()" (input)="unloading.set(text($event))" inputmode="numeric"></label>
        <label class="field"><span>باسکول</span><input [value]="scaleFee()" (input)="scaleFee.set(text($event))" inputmode="numeric"></label>
        <label class="field"><span>انعام</span><input [value]="tip()" (input)="tip.set(text($event))" inputmode="numeric"></label>
        @if (type() !== 'purchase') {
          <label class="field"><span>مساعده / بیعانه</span><input [value]="advance()" (input)="advance.set(text($event))" inputmode="numeric"></label>
        }
        @if (needsAccount()) {
          <label class="field"><span>پرداخت از</span>
            <select [value]="accountId()" (change)="accountId.set(val($event))">
              @for (account of accounts(); track account.id) {
                <option [value]="account.id">{{ account.name }}</option>
              }
            </select>
          </label>
        }
        @if (type() === 'purchase') {
          <label class="check"><input type="checkbox" [checked]="payNow()" (change)="payNow.set(checked($event))"> همین حالا از صندوق پرداخت شود</label>
        }
      </div>
      <label class="field"><span>یادداشت</span><textarea [value]="note()" (input)="note.set(text($event))"></textarea></label>
      <button class="btn btn-primary" type="submit" [disabled]="saving()">ثبت بار</button>
    </form>
  `,
})
export class LoadFormPage {
  readonly type = signal<'consignment' | 'purchase' | 'partnership'>('consignment');
  readonly products = signal<Product[]>([]);
  readonly contacts = signal<Contact[]>([]);
  readonly accounts = signal<Account[]>([]);
  readonly productId = signal('');
  readonly ownerId = signal('');
  readonly partnerId = signal('');
  readonly date = signal(tehranToday());
  readonly crates = signal('');
  readonly weight = signal('');
  readonly commission = signal('8');
  readonly share = signal('50');
  readonly purchase = signal('');
  readonly plate = signal('');
  readonly freight = signal('0');
  readonly unloading = signal('0');
  readonly scaleFee = signal('0');
  readonly tip = signal('0');
  readonly advance = signal('0');
  readonly note = signal('');
  readonly accountId = signal('');
  readonly payNow = signal(true);
  readonly saving = signal(false);
  readonly owners = () => this.contacts().filter((person) => person.isOwner);
  readonly partners = () => this.contacts().filter((person) => person.isPartner);
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  constructor() {
    void this.load();
  }

  needsAccount(): boolean {
    return this.type() === 'purchase' ? this.payNow() : (parseAmount(this.advance()) ?? 0) > 0;
  }

  text(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  val(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }

  checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  async save(event: Event): Promise<void> {
    event.preventDefault();
    const weight = parseAmount(this.weight());
    const crates = parseAmount(this.crates());
    if (weight == null || crates == null) {
      this.toast.error('وزن و تعداد جعبه را وارد کنید');
      return;
    }
    this.saving.set(true);
    try {
      const load = await firstValueFrom(
        this.api.createLoad({
          type: this.type(),
          productId: this.productId(),
          ownerId: this.ownerId() || undefined,
          partnerId: this.type() === 'partnership' ? this.partnerId() || undefined : undefined,
          partnerShare: this.type() === 'partnership' ? parseAmount(this.share()) ?? 0 : 0,
          commissionRate: this.type() === 'purchase' ? 0 : parseAmount(this.commission()) ?? 0,
          crateCount: Math.round(crates),
          netWeight: weight,
          freight: Math.round(parseAmount(this.freight()) ?? 0),
          unloading: Math.round(parseAmount(this.unloading()) ?? 0),
          scaleFee: Math.round(parseAmount(this.scaleFee()) ?? 0),
          tip: Math.round(parseAmount(this.tip()) ?? 0),
          advance: this.type() === 'purchase' ? 0 : Math.round(parseAmount(this.advance()) ?? 0),
          purchasePrice: this.type() === 'purchase' ? Math.round(parseAmount(this.purchase()) ?? 0) : 0,
          payNow: this.payNow(),
          accountId: this.accountId() || undefined,
          plate: this.plate(),
          date: this.date(),
          note: this.note(),
        }),
      );
      this.toast.show('بار ثبت شد');
      await this.router.navigate(['/loads', load.id]);
    } catch (error) {
      this.toast.error(errorText(error));
    } finally {
      this.saving.set(false);
    }
  }

  private async load(): Promise<void> {
    try {
      const [products, contacts, accounts, settings] = await Promise.all([
        firstValueFrom(this.api.products()),
        firstValueFrom(this.api.contacts()),
        firstValueFrom(this.api.accounts()),
        firstValueFrom(this.api.settings()),
      ]);
      this.products.set(products.filter((product) => product.active));
      this.contacts.set(contacts);
      this.accounts.set(accounts);
      this.productId.set(products.find((product) => product.active)?.id ?? '');
      this.accountId.set(accounts.find((account) => account.kind === 'cash_in')?.id ?? accounts[0]?.id ?? '');
      this.commission.set(String(settings.defaultCommission));
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }
}
