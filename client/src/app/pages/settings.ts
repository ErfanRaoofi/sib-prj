import { Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../api.service';
import { errorText, parseAmount } from '../format';
import type { Product } from '../models';
import { StallService } from '../stall.service';
import { ToastService } from '../toast.service';

@Component({
  selector: 'app-settings',
  template: `
    <header class="page-head">
      <div>
        <h1>تنظیمات</h1>
        <p class="lede">مشخصات حجره، کالاها و پشتیبان.</p>
      </div>
    </header>
    <form class="card grid grid-2" style="margin-bottom:12px" (submit)="saveProfile($event)">
      <h2>مشخصات حجره</h2>
      <label class="field"><span>نام حجره</span><input [value]="stallName()" (input)="stallName.set(text($event))"></label>
      <label class="field"><span>شماره غرفه</span><input [value]="stallNumber()" (input)="stallNumber.set(text($event))"></label>
      <label class="field"><span>تلفن</span><input [value]="phone()" (input)="phone.set(text($event))"></label>
      <label class="field"><span>درصد کارمزد پیش‌فرض</span><input [value]="commission()" (input)="commission.set(text($event))" inputmode="decimal"></label>
      <label class="field" style="grid-column:1/-1"><span>آدرس</span><input [value]="address()" (input)="address.set(text($event))"></label>
      <button class="btn btn-primary" type="submit">ذخیره مشخصات</button>
    </form>
    <article class="card" style="margin-bottom:12px">
      <h2>کالاها</h2>
      @for (product of products(); track product.id) {
        <div class="row">
          <span><i [style.background]="product.color" style="display:inline-block;width:10px;height:10px;border-radius:99px"></i> {{ product.name }}</span>
          <button type="button" class="btn" (click)="toggle(product)">{{ product.active ? 'فعال' : 'غیرفعال' }}</button>
        </div>
      }
      <form class="grid grid-2" style="margin-top:12px" (submit)="addProduct($event)">
        <label class="field"><span>نام کالای جدید</span><input [value]="productName()" (input)="productName.set(text($event))"></label>
        <label class="field"><span>رنگ</span>
          <select [value]="productColor()" (change)="productColor.set(val($event))">
            @for (color of colors; track color) { <option [value]="color">{{ color }}</option> }
          </select>
        </label>
        <button class="btn btn-primary" type="submit">افزودن کالا</button>
      </form>
    </article>
    <article class="card" style="margin-bottom:12px">
      <h2>پشتیبان</h2>
      <div class="actions">
        <button type="button" class="btn btn-primary" (click)="exportBackup()">خروجی JSON</button>
        <label class="btn">ورود پشتیبان<input type="file" accept="application/json" hidden (change)="importBackup($event)"></label>
      </div>
    </article>
    <article class="card" style="margin-bottom:12px">
      <h2>نصب اپلیکیشن</h2>
      <p>اگر دکمه «نصب اپلیکیشن» بالای صفحه دیده می‌شود، همان را بزنید.</p>
      <p>در آیفون، Safari را باز کنید، دکمه اشتراک‌گذاری را بزنید و «افزودن به صفحه اصلی» را انتخاب کنید.</p>
      <p>در رایانه، از منوی Chrome یا Edge گزینه نصب سیب را بزنید.</p>
    </article>
    <article class="card">
      <h2>داده‌های نمونه</h2>
      <p class="muted">پاک کردن، همه اطلاعات فعلی را حذف می‌کند.</p>
      <div class="actions" style="margin-top:10px">
        <button type="button" class="btn btn-danger" (click)="clear()">شروع با اطلاعات خالی (حذف داده‌های نمونه)</button>
        <button type="button" class="btn" (click)="reset()">بازگردانی داده‌های نمونه</button>
      </div>
    </article>
  `,
})
export class SettingsPage {
  readonly stallName = signal('');
  readonly stallNumber = signal('');
  readonly phone = signal('');
  readonly address = signal('');
  readonly commission = signal('8');
  readonly products = signal<Product[]>([]);
  readonly productName = signal('');
  readonly productColor = signal('#0f7a4a');
  readonly colors = ['#c23b3b', '#e07a1f', '#d4533a', '#2f8f4e', '#e2b317', '#8e1e3a', '#0f7a4a', '#2458a8'];
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private readonly stall = inject(StallService);

  constructor() {
    void this.reload();
  }

  text(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  val(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }

  async saveProfile(event: Event): Promise<void> {
    event.preventDefault();
    try {
      const saved = await firstValueFrom(
        this.api.saveSettings({
          stallName: this.stallName(),
          stallNumber: this.stallNumber(),
          phone: this.phone(),
          address: this.address(),
          defaultCommission: parseAmount(this.commission()) ?? 0,
        }),
      );
      this.stall.apply(saved);
      this.toast.show('مشخصات حجره ذخیره شد');
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  async addProduct(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.productName().trim()) return;
    try {
      await firstValueFrom(this.api.createProduct({ name: this.productName(), color: this.productColor(), active: true }));
      this.productName.set('');
      this.products.set(await firstValueFrom(this.api.products()));
      this.toast.show('کالا اضافه شد');
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  async toggle(product: Product): Promise<void> {
    try {
      await firstValueFrom(
        this.api.updateProduct(product.id, { name: product.name, color: product.color, active: !product.active }),
      );
      this.products.set(await firstValueFrom(this.api.products()));
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  async exportBackup(): Promise<void> {
    try {
      const data = await firstValueFrom(this.api.backup());
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const link = document.createElement('a');
      const stamp = typeof data['exportedAt'] === 'string' ? data['exportedAt'].slice(0, 10) : 'backup';
      link.href = URL.createObjectURL(blob);
      link.download = `sib-backup-${stamp}.json`;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  async importBackup(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await firstValueFrom(this.api.importBackup(JSON.parse(text) as unknown));
      this.toast.show('پشتیبان وارد شد');
      location.reload();
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  async clear(): Promise<void> {
    if (!confirm('همه اطلاعات، شامل داده‌های نمونه و ثبت‌های خودتان، پاک شود؟')) return;
    try {
      await firstValueFrom(this.api.clearSample());
      location.href = '/';
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  async reset(): Promise<void> {
    if (!confirm('اطلاعات فعلی پاک و داده‌های نمونه دوباره ساخته شود؟')) return;
    try {
      await firstValueFrom(this.api.resetSample());
      location.href = '/';
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  private async reload(): Promise<void> {
    try {
      const [settings, products] = await Promise.all([
        firstValueFrom(this.api.settings()),
        firstValueFrom(this.api.products()),
      ]);
      this.stallName.set(settings.stallName);
      this.stallNumber.set(settings.stallNumber);
      this.phone.set(settings.phone);
      this.address.set(settings.address);
      this.commission.set(String(settings.defaultCommission));
      this.products.set(products);
      this.stall.apply(settings);
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }
}
