import { Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../api.service';
import { ACCOUNT_LABEL, CHEQUE_STATUS, errorText, parseAmount, toman } from '../format';
import { formatJalali, tehranToday } from '../jalali';
import { JalaliField } from '../jalali-field';
import type { Account, Cheque, Contact, Txn } from '../models';
import { ToastService } from '../toast.service';

@Component({
  selector: 'app-treasury',
  imports: [JalaliField],
  template: `
    <header class="page-head">
      <div>
        <h1>صندوق، بانک و چک</h1>
        <p class="lede">موجودی حساب‌ها، انتقال و پیگیری چک.</p>
      </div>
    </header>
    <div class="seg" style="margin-bottom:12px">
      <button type="button" [class.on]="tab() === 'accounts'" (click)="tab.set('accounts')">حساب‌ها</button>
      <button type="button" [class.on]="tab() === 'move'" (click)="tab.set('move')">انتقال و هزینه</button>
      <button type="button" [class.on]="tab() === 'cheques'" (click)="tab.set('cheques')">چک‌ها</button>
    </div>
    @if (tab() === 'accounts') {
      <div class="grid grid-2">
        @for (account of accounts(); track account.id) {
          <button type="button" class="card" [class.pick]="true" [class.on]="selected() === account.id" (click)="open(account.id)">
            <span class="muted">{{ kind[account.kind] }}</span>
            <strong>{{ account.name }}</strong>
            <b class="money">{{ toman(account.balance) }} تومان</b>
          </button>
        }
      </div>
      <article class="card" style="margin-top:12px">
        <h2>گردش حساب</h2>
        @for (txn of txns(); track txn.id) {
          <div class="row">
            <span>{{ jalali(txn.date) }} · {{ txn.description }}</span>
            <b [style.color]="txn.amount < 0 ? 'var(--rose)' : 'var(--green-dark)'">{{ toman(txn.amount) }}</b>
          </div>
        } @empty { <p class="empty">حسابی را انتخاب کنید.</p> }
      </article>
    }
    @if (tab() === 'move') {
      <div class="grid grid-2">
        <form class="card grid" (submit)="transfer($event)">
          <h2>انتقال بین حساب‌ها</h2>
          <label class="field"><span>از</span><select [value]="fromId()" (change)="fromId.set(val($event))">@for (account of accounts(); track account.id) { <option [value]="account.id">{{ account.name }}</option> }</select></label>
          <label class="field"><span>به</span><select [value]="toId()" (change)="toId.set(val($event))">@for (account of accounts(); track account.id) { <option [value]="account.id">{{ account.name }}</option> }</select></label>
          <label class="field"><span>مبلغ</span><input [value]="transferAmount()" (input)="transferAmount.set(text($event))" inputmode="numeric"></label>
          <label class="field"><span>تاریخ</span><app-jalali-field [value]="date()" (valueChange)="date.set($event)" /></label>
          <button class="btn btn-primary" type="submit">انتقال</button>
        </form>
        <form class="card grid" (submit)="expense($event)">
          <h2>ورود یا خروج دستی</h2>
          <label class="field"><span>حساب</span><select [value]="moveAccount()" (change)="moveAccount.set(val($event))">@for (account of accounts(); track account.id) { <option [value]="account.id">{{ account.name }}</option> }</select></label>
          <div class="seg">
            <button type="button" [class.on]="moveDir() === 'out'" (click)="moveDir.set('out')">خروج</button>
            <button type="button" [class.on]="moveDir() === 'in'" (click)="moveDir.set('in')">ورود</button>
          </div>
          <label class="field"><span>مبلغ</span><input [value]="moveAmount()" (input)="moveAmount.set(text($event))" inputmode="numeric"></label>
          <label class="field"><span>شرح</span><input [value]="moveNote()" (input)="moveNote.set(text($event))"></label>
          <button class="btn btn-primary" type="submit">ثبت</button>
        </form>
      </div>
    }
    @if (tab() === 'cheques') {
      <form class="card grid grid-2" style="margin-bottom:12px" (submit)="addCheque($event)">
        <h2>چک جدید</h2>
        <div class="seg">
          <button type="button" [class.on]="chequeDir() === 'in'" (click)="chequeDir.set('in')">دریافتی</button>
          <button type="button" [class.on]="chequeDir() === 'out'" (click)="chequeDir.set('out')">پرداختی</button>
        </div>
        <label class="field"><span>مبلغ</span><input [value]="chequeAmount()" (input)="chequeAmount.set(text($event))" inputmode="numeric"></label>
        <label class="field"><span>سررسید</span><app-jalali-field [value]="due()" (valueChange)="due.set($event)" /></label>
        <label class="field"><span>شماره</span><input [value]="chequeNo()" (input)="chequeNo.set(text($event))"></label>
        <label class="field"><span>بانک</span><input [value]="bank()" (input)="bank.set(text($event))"></label>
        <label class="field"><span>شخص</span>
          <select [value]="contactId()" (change)="contactId.set(val($event))">
            <option value="">—</option>
            @for (person of contacts(); track person.id) { <option [value]="person.id">{{ person.name }}</option> }
          </select>
        </label>
        <label class="field"><span>حساب پاس شدن</span>
          <select [value]="chequeAccount()" (change)="chequeAccount.set(val($event))">
            <option value="">بعداً</option>
            @for (account of accounts(); track account.id) { <option [value]="account.id">{{ account.name }}</option> }
          </select>
        </label>
        <button class="btn btn-primary" type="submit">ثبت چک</button>
      </form>
      <article class="card">
        @for (cheque of cheques(); track cheque.id) {
          <div class="row">
            <span>
              <b>{{ cheque.direction === 'in' ? 'دریافتی' : 'پرداختی' }}</b>
              {{ cheque.contactName || '' }} · {{ cheque.bankName }} · {{ cheque.number }}
              <br><small class="muted">سررسید {{ jalali(cheque.dueDate) }}</small>
            </span>
            <span>
              <b>{{ toman(cheque.amount) }}</b>
              <span class="badge" [class.badge-rose]="cheque.status === 'bounced'" [class.badge-slate]="cheque.status === 'cleared'" [class.badge-amber]="cheque.status === 'pending'">{{ chequeStatus[cheque.status] }}</span>
              @if (cheque.status !== 'cleared') {
                <button type="button" class="btn" (click)="mark(cheque, 'cleared')">پاس شد</button>
              }
              @if (cheque.status === 'pending') {
                <button type="button" class="btn btn-danger" (click)="mark(cheque, 'bounced')">برگشت</button>
              }
            </span>
          </div>
        } @empty { <p class="empty">چکی ثبت نشده.</p> }
      </article>
    }
  `,
})
export class TreasuryPage {
  readonly tab = signal<'accounts' | 'move' | 'cheques'>('accounts');
  readonly accounts = signal<Account[]>([]);
  readonly txns = signal<Txn[]>([]);
  readonly cheques = signal<Cheque[]>([]);
  readonly contacts = signal<Contact[]>([]);
  readonly selected = signal('');
  readonly fromId = signal('');
  readonly toId = signal('');
  readonly transferAmount = signal('');
  readonly moveAccount = signal('');
  readonly moveDir = signal<'in' | 'out'>('out');
  readonly moveAmount = signal('');
  readonly moveNote = signal('');
  readonly date = signal(tehranToday());
  readonly due = signal(tehranToday());
  readonly chequeDir = signal<'in' | 'out'>('in');
  readonly chequeAmount = signal('');
  readonly chequeNo = signal('');
  readonly bank = signal('');
  readonly contactId = signal('');
  readonly chequeAccount = signal('');
  readonly kind = ACCOUNT_LABEL;
  readonly chequeStatus = CHEQUE_STATUS;
  readonly toman = toman;
  readonly jalali = formatJalali;
  private readonly api = inject(ApiService);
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

  async open(id: string): Promise<void> {
    this.selected.set(id);
    this.txns.set(await firstValueFrom(this.api.txns(id)));
  }

  async transfer(event: Event): Promise<void> {
    event.preventDefault();
    const amount = parseAmount(this.transferAmount());
    if (!amount) return;
    try {
      this.accounts.set(
        await firstValueFrom(
          this.api.transfer({ fromId: this.fromId(), toId: this.toId(), amount: Math.round(amount), date: this.date() }),
        ),
      );
      this.transferAmount.set('');
      this.toast.show('انتقال ثبت شد');
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  async expense(event: Event): Promise<void> {
    event.preventDefault();
    const amount = parseAmount(this.moveAmount());
    if (!amount || !this.moveNote().trim()) {
      this.toast.error('مبلغ و شرح را وارد کنید');
      return;
    }
    try {
      this.accounts.set(
        await firstValueFrom(
          this.api.accountMove({
            accountId: this.moveAccount(),
            direction: this.moveDir(),
            amount: Math.round(amount),
            date: this.date(),
            description: this.moveNote(),
          }),
        ),
      );
      this.moveAmount.set('');
      this.moveNote.set('');
      this.toast.show('سند صندوق ثبت شد');
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  async addCheque(event: Event): Promise<void> {
    event.preventDefault();
    const amount = parseAmount(this.chequeAmount());
    if (!amount) return;
    try {
      await firstValueFrom(
        this.api.createCheque({
          direction: this.chequeDir(),
          amount: Math.round(amount),
          dueDate: this.due(),
          number: this.chequeNo(),
          bankName: this.bank(),
          contactId: this.contactId() || undefined,
          accountId: this.chequeAccount() || undefined,
        }),
      );
      this.chequeAmount.set('');
      this.cheques.set(await firstValueFrom(this.api.cheques()));
      this.toast.show('چک ثبت شد');
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  async mark(cheque: Cheque, status: 'cleared' | 'bounced'): Promise<void> {
    try {
      await firstValueFrom(
        this.api.chequeStatus(cheque.id, {
          status,
          accountId: cheque.accountId ?? this.chequeAccount() ?? undefined,
          date: tehranToday(),
        }),
      );
      this.cheques.set(await firstValueFrom(this.api.cheques()));
      this.accounts.set(await firstValueFrom(this.api.accounts()));
      this.toast.show(status === 'cleared' ? 'چک پاس شد' : 'چک برگشت خورد');
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  private async reload(): Promise<void> {
    try {
      const [accounts, cheques, contacts] = await Promise.all([
        firstValueFrom(this.api.accounts()),
        firstValueFrom(this.api.cheques()),
        firstValueFrom(this.api.contacts()),
      ]);
      this.accounts.set(accounts);
      this.cheques.set(cheques);
      this.contacts.set(contacts);
      this.fromId.set(accounts[0]?.id ?? '');
      this.toId.set(accounts[1]?.id ?? accounts[0]?.id ?? '');
      this.moveAccount.set(accounts[0]?.id ?? '');
      if (accounts[0]) await this.open(accounts[0].id);
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }
}
