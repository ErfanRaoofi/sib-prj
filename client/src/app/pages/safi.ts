import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiService } from '../api.service';
import { errorText, kilo, parseAmount, plain, toman } from '../format';
import { formatJalali, tehranToday } from '../jalali';
import { JalaliField } from '../jalali-field';
import type { Account, Load, Safi } from '../models';
import { PrintService } from '../print.service';
import { ToastService } from '../toast.service';

@Component({
  selector: 'app-safi',
  imports: [RouterLink, JalaliField],
  template: `
    <header class="page-head">
      <div>
        <h1>صافی بار</h1>
        <p class="lede">محاسبه مبلغ قابل پرداخت به صاحب بار یا شریک.</p>
      </div>
    </header>
    <div class="safi-layout">
      <div class="picks">
        @for (load of loads(); track load.id) {
          <a class="pick" [class.on]="current()?.load.id === load.id" [routerLink]="['/safi', load.id]">
            <strong>{{ load.product.name }}</strong>
            <span class="muted">بار {{ plain(load.code) }} · {{ load.owner?.name || load.partner?.name }}</span>
            <span>{{ load.settled ? 'تسویه‌شده' : 'مانده ' + toman(load.grossSales) }}</span>
          </a>
        } @empty { <p class="empty">بار حق‌العملی یا شراکی نیست.</p> }
      </div>
      @if (current(); as doc) {
        <article class="card">
          @if (!doc.applicable) {
            <p>برای خرید قطعی برگ صافی صادر نمی‌شود. سود حجره در صفحه خود بار است.</p>
          } @else {
            <h2>{{ doc.load.product.name }} — {{ doc.payee?.name }}</h2>
            <p class="muted">بار {{ plain(doc.load.code) }} · {{ jalali(doc.load.date) }}</p>
            <div class="table-wrap">
              <table>
                <thead><tr><th>فاکتور</th><th>مشتری</th><th>وزن</th><th>مبلغ</th></tr></thead>
                <tbody>
                  @for (sale of doc.sales; track sale.invoiceNo) {
                    <tr>
                      <td>{{ plain(sale.invoiceNo) }}</td>
                      <td>{{ sale.customerName }}</td>
                      <td>{{ kilo(sale.weight) }}</td>
                      <td>{{ toman(sale.total) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
            <div class="row"><span>فروش ناخالص</span><b>{{ toman(doc.gross) }}</b></div>
            <div class="row"><span>کارمزد حجره ({{ plain(doc.load.commissionRate) }}٪)</span><b>{{ toman(doc.commission) }}</b></div>
            <div class="row"><span>کرایه، تخلیه، باسکول، انعام</span><b>{{ toman(doc.costs) }}</b></div>
            @if (doc.partnerShareAmount != null) {
              <div class="row"><span>سهم شریک</span><b>{{ toman(doc.partnerShareAmount) }}</b></div>
            }
            <div class="row"><span>مساعده</span><b>{{ toman(doc.advance) }}</b></div>
            <div class="row"><span>مبلغ صافی قابل پرداخت</span><b class="money">{{ toman(doc.payable) }} تومان</b></div>
            <div class="row"><span>مانده پرداخت</span><b>{{ toman(doc.remaining) }}</b></div>
            <div class="actions" style="margin:12px 0">
              <button type="button" class="btn btn-primary" (click)="print.openSafi(doc)">چاپ برگ صافی</button>
              <button type="button" class="btn" (click)="copy(doc.sms)">کپی متن پیامک</button>
            </div>
            @if (doc.remaining > 0) {
              <form class="grid grid-2" (submit)="pay($event)">
                <label class="field"><span>پرداخت از</span>
                  <select [value]="accountId()" (change)="accountId.set(val($event))">
                    @for (account of accounts(); track account.id) { <option [value]="account.id">{{ account.name }}</option> }
                  </select>
                </label>
                <label class="field"><span>مبلغ</span><input [value]="amount()" (input)="amount.set(text($event))" inputmode="numeric"></label>
                <label class="field"><span>تاریخ</span><app-jalali-field [value]="date()" (valueChange)="date.set($event)" /></label>
                <button class="btn btn-primary" type="submit">ثبت پرداخت صافی</button>
              </form>
            }
          }
        </article>
      } @else {
        <article class="card"><p class="empty">{{ waiting() ? 'در حال محاسبه صافی…' : 'یک بار را برای صدور صافی انتخاب کنید.' }}</p></article>
      }
    </div>
  `,
})
export class SafiPage {
  readonly loads = signal<Load[]>([]);
  readonly current = signal<Safi | null>(null);
  readonly accounts = signal<Account[]>([]);
  readonly accountId = signal('');
  readonly amount = signal('');
  readonly date = signal(tehranToday());
  readonly waiting = signal(false);
  readonly toman = toman;
  readonly kilo = kilo;
  readonly plain = plain;
  readonly jalali = formatJalali;
  readonly print = inject(PrintService);
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const id = params.get('id');
      if (id) void this.open(id);
    });
    void this.bootstrap();
  }

  text(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  val(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }

  async copy(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.toast.show('متن پیامک صافی کپی شد');
    } catch {
      this.toast.error('کپی متن پیامک ممکن نشد');
    }
  }

  async pay(event: Event): Promise<void> {
    event.preventDefault();
    const doc = this.current();
    const value = parseAmount(this.amount());
    if (!doc || !value) return;
    try {
      const next = await firstValueFrom(
        this.api.settle(doc.load.id, { accountId: this.accountId(), date: this.date(), amount: Math.round(value) }),
      );
      this.current.set(next);
      this.toast.show('پرداخت صافی ثبت شد');
      this.loads.set(await firstValueFrom(this.api.loads()));
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  private async bootstrap(): Promise<void> {
    try {
      const [loads, accounts] = await Promise.all([
        firstValueFrom(this.api.loads()),
        firstValueFrom(this.api.accounts()),
      ]);
      this.loads.set(loads.filter((load) => load.type !== 'purchase'));
      this.accounts.set(accounts);
      this.accountId.set(accounts.find((account) => account.kind === 'cash_in')?.id ?? accounts[0]?.id ?? '');
      if (!this.route.snapshot.paramMap.get('id') && this.loads()[0]) {
        await this.router.navigate(['/safi', this.loads()[0].id]);
      }
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  private async open(id: string): Promise<void> {
    this.waiting.set(true);
    try {
      const doc = await firstValueFrom(this.api.safi(id));
      this.current.set(doc);
      this.amount.set(doc.remaining > 0 ? String(doc.remaining) : '');
    } catch (error) {
      this.toast.error(errorText(error));
    } finally {
      this.waiting.set(false);
    }
  }
}
