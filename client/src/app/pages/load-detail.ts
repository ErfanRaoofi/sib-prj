import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../api.service';
import { STATUS_LABEL, TYPE_LABEL, errorText, kilo, parseAmount, plain, toman } from '../format';
import { formatJalali, tehranToday } from '../jalali';
import { JalaliField } from '../jalali-field';
import type { Account, Load } from '../models';
import { ToastService } from '../toast.service';

@Component({
  selector: 'app-load-detail',
  imports: [RouterLink, JalaliField],
  template: `
    @if (load(); as item) {
      <header class="page-head">
        <div>
          <h1>{{ item.product.name }}</h1>
          <p class="lede">بار {{ plain(item.code) }} · {{ type[item.type] }} · {{ status[item.status] }}</p>
        </div>
        <a class="btn" routerLink="/loads">فهرست بارها</a>
      </header>
      <article class="card" style="margin-bottom:12px">
        <div class="row"><span>صاحب بار</span><b>{{ item.owner?.name || '—' }}</b></div>
        @if (item.partner) { <div class="row"><span>شریک</span><b>{{ item.partner.name }} ({{ plain(item.partnerShare) }}٪)</b></div> }
        <div class="row"><span>تاریخ</span><b>{{ jalali(item.date) }}</b></div>
        <div class="row"><span>پلاک</span><b>{{ item.plate || '—' }}</b></div>
        <div class="row"><span>جعبه</span><b>{{ plain(item.remainingCrates) }} از {{ plain(item.crateCount) }}</b></div>
        <div class="row"><span>وزن</span><b>{{ kilo(item.remainingWeight) }} از {{ kilo(item.netWeight) }} کیلو</b></div>
        <div class="meter"><span [style.width.%]="share(item)"></span></div>
        <div class="row"><span>کارمزد</span><b>{{ plain(item.commissionRate) }}٪</b></div>
        <div class="row"><span>کرایه / تخلیه / باسکول / انعام</span><b>{{ toman(item.freight) }} · {{ toman(item.unloading) }} · {{ toman(item.scaleFee) }} · {{ toman(item.tip) }}</b></div>
        <div class="row"><span>مساعده</span><b>{{ toman(item.advance) }}</b></div>
        <div class="row"><span>فروش ثبت‌شده</span><b>{{ toman(item.grossSales) }} تومان</b></div>
        @if (item.type === 'purchase') {
          <div class="row no-print"><span>قیمت خرید هر کیلو (فقط حجره)</span><b>{{ toman(item.purchasePrice) }}</b></div>
          <div class="row no-print"><span>سود تقریبی فروش‌رفته</span><b>{{ toman(item.purchaseProfit ?? 0) }}</b></div>
        }
        @if (item.weightLoss) { <div class="row"><span>افت وزن</span><b>{{ kilo(item.weightLoss) }} کیلو</b></div> }
        @if (item.note) { <p>{{ item.note }}</p> }
      </article>
      <div class="actions" style="margin-bottom:12px">
        @if (item.status === 'active') {
          <a class="btn btn-primary" [routerLink]="['/sales']" [queryParams]="{ load: item.id }">فروش از این بار</a>
        }
        @if (item.type !== 'purchase') {
          <a class="btn" [routerLink]="['/safi', item.id]">برگ صافی</a>
        }
      </div>
      @if (item.status === 'active' && item.type !== 'purchase') {
        <form class="card grid grid-2" style="margin-bottom:12px" (submit)="giveAdvance($event)">
          <h2>مساعده</h2>
          <label class="field"><span>مبلغ</span><input [value]="advance()" (input)="advance.set(text($event))" inputmode="numeric"></label>
          <label class="field"><span>از صندوق</span>
            <select [value]="accountId()" (change)="accountId.set(val($event))">
              @for (account of accounts(); track account.id) { <option [value]="account.id">{{ account.name }}</option> }
            </select>
          </label>
          <label class="field"><span>تاریخ</span><app-jalali-field [value]="date()" (valueChange)="date.set($event)" /></label>
          <button class="btn btn-primary" type="submit">ثبت مساعده</button>
        </form>
      }
      @if (item.status === 'active') {
        <form class="card grid grid-2" (submit)="finish($event, 'close')">
          <h2>بستن بار</h2>
          <label class="field"><span>افت وزن (کیلو)</span><input [value]="loss()" (input)="loss.set(text($event))" inputmode="decimal"></label>
          <button class="btn" type="submit">بستن و صفر کردن مانده</button>
          <button class="btn" type="button" (click)="finish($event, 'carry')">انتقال مانده (بار ناتمام)</button>
          <button class="btn btn-danger" type="button" (click)="remove()">حذف بار</button>
        </form>
      }
    } @else {
      <p class="empty">در حال بارگذاری…</p>
    }
  `,
})
export class LoadDetailPage {
  readonly load = signal<Load | null>(null);
  readonly accounts = signal<Account[]>([]);
  readonly advance = signal('');
  readonly loss = signal('0');
  readonly date = signal(tehranToday());
  readonly accountId = signal('');
  readonly type = TYPE_LABEL;
  readonly status = STATUS_LABEL;
  readonly toman = toman;
  readonly kilo = kilo;
  readonly plain = plain;
  readonly jalali = formatJalali;
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);

  constructor() {
    void this.reload();
  }

  share(item: Load): number {
    if (!item.netWeight) return 0;
    return Math.max(0, Math.min(100, (item.remainingWeight / item.netWeight) * 100));
  }

  text(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  val(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }

  async giveAdvance(event: Event): Promise<void> {
    event.preventDefault();
    const item = this.load();
    const amount = parseAmount(this.advance());
    if (!item || !amount) {
      this.toast.error('مبلغ مساعده را وارد کنید');
      return;
    }
    try {
      this.load.set(await firstValueFrom(this.api.advance(item.id, { amount, accountId: this.accountId(), date: this.date() })));
      this.advance.set('');
      this.toast.show('مساعده ثبت شد');
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  async finish(event: Event, kind: 'close' | 'carry'): Promise<void> {
    event.preventDefault();
    const item = this.load();
    if (!item) return;
    const weightLoss = parseAmount(this.loss()) ?? 0;
    try {
      const updated =
        kind === 'close'
          ? await firstValueFrom(this.api.closeLoad(item.id, { weightLoss, date: this.date() }))
          : await firstValueFrom(this.api.carryLoad(item.id, { weightLoss, date: this.date() }));
      this.load.set(updated);
      this.toast.show(kind === 'close' ? 'بار بسته شد' : 'مانده به بار جدید منتقل شد');
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  async remove(): Promise<void> {
    const item = this.load();
    if (!item || !confirm('این بار حذف شود؟')) return;
    try {
      await firstValueFrom(this.api.removeLoad(item.id));
      this.toast.show('بار حذف شد');
      history.back();
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  private async reload(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) return;
    try {
      const [load, accounts] = await Promise.all([
        firstValueFrom(this.api.load(id)),
        firstValueFrom(this.api.accounts()),
      ]);
      this.load.set(load);
      this.accounts.set(accounts);
      this.accountId.set(accounts.find((account) => account.kind === 'cash_in')?.id ?? '');
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }
}
