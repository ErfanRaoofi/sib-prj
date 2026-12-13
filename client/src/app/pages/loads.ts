import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../api.service';
import { STATUS_LABEL, TYPE_LABEL, errorText, kilo, plain, toman } from '../format';
import { formatJalali } from '../jalali';
import type { Load } from '../models';
import { ToastService } from '../toast.service';

@Component({
  selector: 'app-loads',
  imports: [RouterLink],
  template: `
    <header class="page-head">
      <div>
        <h1>بارها</h1>
        <p class="lede">ورود بار حق‌العملی، خرید قطعی یا شراکی و پیگیری مانده.</p>
      </div>
      <a class="btn btn-primary" routerLink="/loads/new">ثبت بار جدید</a>
    </header>
    <div class="seg" style="margin-bottom:12px">
      @for (item of filters; track item.id) {
        <button type="button" [class.on]="filter() === item.id" (click)="filter.set(item.id)">{{ item.label }}</button>
      }
    </div>
    <div class="grid">
      @for (load of visible(); track load.id) {
        <a class="card" [routerLink]="['/loads', load.id]" style="text-decoration:none;color:inherit">
          <div class="row">
            <strong>{{ load.product.name }}</strong>
            <span class="badge" [class.badge-amber]="load.type === 'partnership'" [class.badge-slate]="load.type === 'purchase'">{{ type[load.type] }}</span>
          </div>
          <p class="muted">بار {{ plain(load.code) }} · {{ load.owner?.name || load.partner?.name || 'بدون صاحب' }} · {{ jalali(load.date) }}</p>
          <p>مانده {{ kilo(load.remainingWeight) }} کیلو از {{ kilo(load.netWeight) }} · {{ plain(load.remainingCrates) }} جعبه</p>
          <div class="meter"><span [style.width.%]="share(load)"></span></div>
          <p style="margin-top:8px">
            <span class="badge" [class.badge-slate]="load.status !== 'active'">{{ status[load.status] }}</span>
            @if (load.settled) { <span class="badge badge-slate">تسویه‌شده</span> }
            <b class="money">{{ toman(load.grossSales) }}</b>
          </p>
        </a>
      } @empty {
        <p class="empty">باری در این فهرست نیست.</p>
      }
    </div>
  `,
})
export class LoadsPage {
  readonly loads = signal<Load[]>([]);
  readonly filter = signal('active');
  readonly filters = [
    { id: 'active', label: 'فعال' },
    { id: 'carried', label: 'منتقل‌شده' },
    { id: 'closed', label: 'بسته‌شده' },
    { id: 'all', label: 'همه' },
  ];
  readonly visible = computed(() => {
    const filter = this.filter();
    return this.loads().filter((load) => filter === 'all' || load.status === filter);
  });
  readonly type = TYPE_LABEL;
  readonly status = STATUS_LABEL;
  readonly toman = toman;
  readonly kilo = kilo;
  readonly plain = plain;
  readonly jalali = formatJalali;
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  constructor() {
    void this.load();
  }

  share(load: Load): number {
    if (!load.netWeight) return 0;
    return Math.max(0, Math.min(100, (load.remainingWeight / load.netWeight) * 100));
  }

  private async load(): Promise<void> {
    try {
      this.loads.set(await firstValueFrom(this.api.loads()));
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }
}
