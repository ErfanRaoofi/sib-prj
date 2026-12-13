import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../api.service';
import { balanceWord, errorText, parseAmount, toman } from '../format';
import { formatJalali, tehranToday } from '../jalali';
import { JalaliField } from '../jalali-field';
import type { Account, ContactDetail } from '../models';
import { ToastService } from '../toast.service';

@Component({
  selector: 'app-contact-detail',
  imports: [RouterLink, JalaliField],
  template: `
    @if (person(); as item) {
      <header class="page-head">
        <div>
          <h1>{{ item.name }}</h1>
          <p class="lede">{{ item.phone || 'بدون تلفن' }}</p>
        </div>
        <a class="btn" routerLink="/contacts">اشخاص</a>
      </header>
      <article class="card hero" style="margin-bottom:12px">
        <p class="kicker">مانده حساب</p>
        <b>{{ toman(Math.abs(item.balance)) }}</b>
        <p>{{ balanceWord(item.balance) }}</p>
      </article>
      <form class="card grid grid-2" style="margin-bottom:12px" (submit)="move($event)">
        <h2>دریافت یا پرداخت</h2>
        <div class="seg">
          <button type="button" [class.on]="direction() === 'receipt'" (click)="direction.set('receipt')">دریافت</button>
          <button type="button" [class.on]="direction() === 'payment'" (click)="direction.set('payment')">پرداخت</button>
        </div>
        <label class="field"><span>مبلغ</span><input [value]="amount()" (input)="amount.set(text($event))" inputmode="numeric"></label>
        <label class="field"><span>صندوق</span>
          <select [value]="accountId()" (change)="accountId.set(val($event))">
            @for (account of accounts(); track account.id) { <option [value]="account.id">{{ account.name }}</option> }
          </select>
        </label>
        <label class="field"><span>تاریخ</span><app-jalali-field [value]="date()" (valueChange)="date.set($event)" /></label>
        <label class="field"><span>شرح</span><input [value]="note()" (input)="note.set(text($event))"></label>
        <button class="btn btn-primary" type="submit">ثبت</button>
      </form>
      <article class="card">
        <h2>ریز حساب</h2>
        <div class="table-wrap">
          <table>
            <thead><tr><th>تاریخ</th><th>شرح</th><th>مبلغ</th><th>مانده</th></tr></thead>
            <tbody>
              @for (line of item.ledger; track $index) {
                <tr>
                  <td>{{ jalali(line.date) }}</td>
                  <td>{{ line.description }}</td>
                  <td>{{ line.amount > 0 ? 'بد' : 'بس' }} {{ toman(Math.abs(line.amount)) }}</td>
                  <td>{{ balanceWord(line.running) }} {{ toman(Math.abs(line.running)) }}</td>
                </tr>
              } @empty { <tr><td colspan="4">گردشی ثبت نشده.</td></tr> }
            </tbody>
          </table>
        </div>
      </article>
    }
  `,
})
export class ContactDetailPage {
  readonly person = signal<ContactDetail | null>(null);
  readonly accounts = signal<Account[]>([]);
  readonly direction = signal<'receipt' | 'payment'>('receipt');
  readonly amount = signal('');
  readonly accountId = signal('');
  readonly date = signal(tehranToday());
  readonly note = signal('');
  readonly toman = toman;
  readonly balanceWord = balanceWord;
  readonly jalali = formatJalali;
  readonly Math = Math;
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly toast = inject(ToastService);

  constructor() {
    void this.reload();
  }

  text(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  val(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }

  async move(event: Event): Promise<void> {
    event.preventDefault();
    const item = this.person();
    const amount = parseAmount(this.amount());
    if (!item || !amount) return;
    try {
      this.person.set(
        await firstValueFrom(
          this.api.ledgerMove(item.id, {
            direction: this.direction(),
            amount: Math.round(amount),
            accountId: this.accountId(),
            date: this.date(),
            description: this.note(),
          }),
        ),
      );
      this.amount.set('');
      this.note.set('');
      this.toast.show('سند ثبت شد');
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  private async reload(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) return;
    try {
      const [person, accounts] = await Promise.all([
        firstValueFrom(this.api.contact(id)),
        firstValueFrom(this.api.accounts()),
      ]);
      this.person.set(person);
      this.accounts.set(accounts);
      this.accountId.set(accounts[0]?.id ?? '');
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }
}
