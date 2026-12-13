import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../api.service';
import { PAY_LABEL, kilo, toman } from '../format';
import { formatJalali } from '../jalali';
import type { Dashboard } from '../models';
import { PrintService } from '../print.service';
import { errorText } from '../format';
import { ToastService } from '../toast.service';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink],
  template: `
    <header class="page-head">
      <div>
        <h1>داشبورد روزانه</h1>
        <p class="lede">فروش امروز، مانده بارها و وضعیت صندوق.</p>
      </div>
    </header>
    @if (data(); as dash) {
      <section class="grid grid-4" style="margin-bottom:12px">
        <a class="btn btn-primary" routerLink="/loads/new">ثبت بار جدید</a>
        <a class="btn btn-primary" routerLink="/sales">فروش سریع پای بار</a>
        <a class="btn" routerLink="/safi">صدور صافی</a>
        <a class="btn" routerLink="/treasury">صندوق و چک</a>
      </section>
      <article class="card hero" style="margin-bottom:12px">
        <p class="kicker">فروش امروز · {{ plainCount(dash.sales.count) }} فاکتور</p>
        <b>{{ toman(dash.sales.total) }}</b>
        <p>تومان</p>
        <div class="grid grid-3" style="margin-top:12px">
          <div><span class="kicker">نقد</span><strong>{{ toman(dash.sales.cash) }}</strong></div>
          <div><span class="kicker">کارتخوان</span><strong>{{ toman(dash.sales.card) }}</strong></div>
          <div><span class="kicker">نسیه</span><strong>{{ toman(dash.sales.credit) }}</strong></div>
        </div>
      </article>
      <div class="grid grid-2">
        <article class="card">
          <h2>بارهای فعال</h2>
          <p class="muted">{{ plainCount(dash.active.count) }} بار · مانده {{ kilo(dash.active.weight) }} کیلو · {{ plainCount(dash.active.crates) }} جعبه</p>
          @for (load of dash.active.loads; track load.id) {
            <a class="row" [routerLink]="['/loads', load.id]">
              <span><i [style.background]="load.product.color" style="display:inline-block;width:8px;height:8px;border-radius:99px"></i> {{ load.product.name }}</span>
              <b>{{ kilo(load.remainingWeight) }} کیلو</b>
            </a>
          } @empty { <p class="empty">بار فعالی نیست.</p> }
        </article>
        <article class="card">
          <h2>صندوق‌ها</h2>
          @for (account of dash.accounts; track account.id) {
            <div class="row">
              <span>{{ account.name }}</span>
              <b class="money">{{ toman(account.balance) }}</b>
            </div>
          }
        </article>
        <article class="card">
          <h2>چک‌های در جریان</h2>
          @for (cheque of dash.cheques; track cheque.id) {
            <div class="row">
              <span>{{ cheque.direction === 'in' ? 'دریافتی' : 'پرداختی' }} {{ cheque.contactName }} · {{ jalali(cheque.dueDate) }}</span>
              <b>{{ toman(cheque.amount) }}</b>
            </div>
          } @empty { <p class="empty">چک بازی نیست.</p> }
        </article>
        <article class="card">
          <h2>فروش‌های امروز</h2>
          @for (sale of dash.recentSales; track sale.id) {
            <div class="row">
              <span>{{ sale.productName }} · {{ sale.customerName }} · {{ pay[sale.payMethod] }}</span>
              <span>
                <b>{{ toman(sale.total) }}</b>
                <button type="button" class="btn" (click)="showInvoice(sale.id)">فاکتور</button>
              </span>
            </div>
          } @empty { <p class="empty">امروز هنوز فروشی ثبت نشده.</p> }
        </article>
      </div>
    } @else if (!failed()) {
      <p class="empty">در حال بارگذاری…</p>
    }
  `,
})
export class DashboardPage {
  readonly data = signal<Dashboard | null>(null);
  readonly failed = signal(false);
  readonly toman = toman;
  readonly kilo = kilo;
  readonly jalali = formatJalali;
  readonly pay = PAY_LABEL;
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private readonly print = inject(PrintService);

  constructor() {
    void this.load();
  }

  plainCount(value: number): string {
    return toman(value);
  }

  async showInvoice(id: string): Promise<void> {
    try {
      this.print.openInvoice(await firstValueFrom(this.api.invoice(id)));
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  private async load(): Promise<void> {
    try {
      this.data.set(await firstValueFrom(this.api.dashboard()));
    } catch (error) {
      this.failed.set(true);
      this.toast.error(errorText(error));
    }
  }
}
