import { Component, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../api.service';
import { CHEQUE_STATUS, errorText, inputText, parseAmount, toman } from '../format';
import { JalaliField } from '../jalali-field';
import { formatJalali, tehranToday } from '../jalali';
import type { Account, Cheque, Contact, Txn } from '../models';
import { ToastService } from '../toast.service';

@Component({
  selector: 'app-treasury',
  imports: [JalaliField],
  template: `
    <header class="page-head">
      <h1>صندوق و چک</h1>
    </header>
    <div class="accounts" style="margin-bottom:12px">
      @for (account of accounts(); track account.id) {
        <button type="button" class="account-card" [class.on]="selected() === account.id" (click)="open(account.id)">
          <strong>{{ account.name }}</strong>
          <b class="money">{{ toman(account.balance) }}</b>
        </button>
      }
    </div>
    <article class="card" style="margin-bottom:12px">
      <h2>گردش {{ selectedName() }}</h2>
      <div class="txn-scroll">
        @for (txn of txns(); track txn.id) {
          <div class="row">
            <span>{{ jalali(txn.date) }} · {{ txn.description }}</span>
            <b [style.color]="txn.amount < 0 ? 'var(--rose)' : 'var(--green-dark)'">{{ toman(txn.amount) }}</b>
          </div>
        } @empty { <p class="empty">گردشی نیست.</p> }
      </div>
    </article>
    <form class="card transfer" style="margin-bottom:12px" (submit)="transfer($event)">
      <label class="field"><span>از</span>
        <select [value]="fromId()" (change)="fromId.set(text($event))">
          @for (account of accounts(); track account.id) { <option [value]="account.id">{{ account.name }}</option> }
        </select>
      </label>
      <label class="field"><span>به</span>
        <select [value]="toId()" (change)="toId.set(text($event))">
          @for (account of accounts(); track account.id) { <option [value]="account.id">{{ account.name }}</option> }
        </select>
      </label>
      <label class="field"><span>مبلغ</span><input [value]="transferAmount()" (input)="transferAmount.set(text($event))" inputmode="numeric" autocomplete="off"></label>
      <button class="btn btn-primary" type="submit">انتقال</button>
    </form>
    <details class="fold card" style="margin-bottom:12px">
      <summary>ورود یا خروج دستی</summary>
      <form class="stack" (submit)="expense($event)">
        <div class="pair">
          <label class="field"><span>حساب</span>
            <select [value]="moveAccount()" (change)="moveAccount.set(text($event))">
              @for (account of accounts(); track account.id) { <option [value]="account.id">{{ account.name }}</option> }
            </select>
          </label>
          <label class="field"><span>مبلغ</span><input [value]="moveAmount()" (input)="moveAmount.set(text($event))" inputmode="numeric"></label>
        </div>
        <div class="seg slim">
          <button type="button" [class.on]="moveDir() === 'out'" (click)="moveDir.set('out')">خروج</button>
          <button type="button" [class.on]="moveDir() === 'in'" (click)="moveDir.set('in')">ورود</button>
        </div>
        <label class="field"><span>شرح</span><input [value]="moveNote()" (input)="moveNote.set(text($event))"></label>
        <button class="btn btn-primary" type="submit">ثبت</button>
      </form>
    </details>
    <article class="card stack">
      <h2>چک‌ها</h2>
      @for (cheque of cheques(); track cheque.id) {
        <div class="row">
          <span>
            <b>{{ cheque.direction === 'in' ? 'دریافتی' : 'پرداختی' }}</b>
            {{ cheque.contactName || '' }}
            @if (cheque.number || cheque.bankName) { · {{ cheque.bankName }} {{ cheque.number }} }
            <small class="muted">سررسید {{ jalali(cheque.dueDate) }}</small>
          </span>
          <span class="sale-actions">
            <b class="money">{{ toman(cheque.amount) }}</b>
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
      <details class="fold">
        <summary>چک جدید</summary>
        <form class="stack" (submit)="addCheque($event)">
          <div class="seg slim">
            <button type="button" [class.on]="chequeDir() === 'in'" (click)="chequeDir.set('in')">دریافتی</button>
            <button type="button" [class.on]="chequeDir() === 'out'" (click)="chequeDir.set('out')">پرداختی</button>
          </div>
          <div class="pair">
            <label class="field"><span>مبلغ</span><input [value]="chequeAmount()" (input)="chequeAmount.set(text($event))" inputmode="numeric"></label>
            <label class="field"><span>سررسید</span><app-jalali-field [value]="due()" (valueChange)="due.set($event)" /></label>
          </div>
          <div class="pair">
            <label class="field"><span>شماره</span><input [value]="chequeNo()" (input)="chequeNo.set(text($event))"></label>
            <label class="field"><span>بانک</span><input [value]="bank()" (input)="bank.set(text($event))"></label>
          </div>
          <div class="pair">
            <label class="field"><span>شخص</span>
              <select [value]="contactId()" (change)="contactId.set(text($event))">
                <option value="">—</option>
                @for (person of contacts(); track person.id) { <option [value]="person.id">{{ person.name }}</option> }
              </select>
            </label>
            <label class="field"><span>حساب پاس شدن</span>
              <select [value]="chequeAccount()" (change)="chequeAccount.set(text($event))">
                <option value="">بعداً</option>
                @for (account of accounts(); track account.id) { <option [value]="account.id">{{ account.name }}</option> }
              </select>
            </label>
          </div>
          <button class="btn btn-primary" type="submit">ثبت چک</button>
        </form>
      </details>
    </article>
  `,
})
export class TreasuryPage {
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
  readonly due = signal(tehranToday());
  readonly chequeDir = signal<'in' | 'out'>('in');
  readonly chequeAmount = signal('');
  readonly chequeNo = signal('');
  readonly bank = signal('');
  readonly contactId = signal('');
  readonly chequeAccount = signal('');
  readonly chequeStatus = CHEQUE_STATUS;
  readonly toman = toman;
  readonly jalali = formatJalali;
  readonly text = inputText;
  readonly selectedName = computed(() => this.accounts().find((account) => account.id === this.selected())?.name ?? '');
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  constructor() {
    void this.reload();
  }

  async open(id: string): Promise<void> {
    this.selected.set(id);
    try {
      this.txns.set(await firstValueFrom(this.api.txns(id)));
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  async transfer(event: Event): Promise<void> {
    event.preventDefault();
    const amount = parseAmount(this.transferAmount());
    if (!amount) {
      this.toast.error('مبلغ انتقال را وارد کنید');
      return;
    }
    try {
      this.accounts.set(
        await firstValueFrom(
          this.api.transfer({ fromId: this.fromId(), toId: this.toId(), amount: Math.round(amount), date: tehranToday() }),
        ),
      );
      this.transferAmount.set('');
      this.toast.show('انتقال ثبت شد');
      if (this.selected()) await this.open(this.selected());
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
            date: tehranToday(),
            description: this.moveNote(),
          }),
        ),
      );
      this.moveAmount.set('');
      this.moveNote.set('');
      this.toast.show('سند صندوق ثبت شد');
      if (this.selected()) await this.open(this.selected());
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  async addCheque(event: Event): Promise<void> {
    event.preventDefault();
    const amount = parseAmount(this.chequeAmount());
    if (!amount) {
      this.toast.error('مبلغ چک را وارد کنید');
      return;
    }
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
      this.chequeNo.set('');
      this.bank.set('');
      this.cheques.set(await firstValueFrom(this.api.cheques()));
      this.toast.show('چک ثبت شد');
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  async mark(cheque: Cheque, status: 'cleared' | 'bounced'): Promise<void> {
    const fallback =
      cheque.direction === 'out'
        ? this.accounts().find((account) => account.kind === 'cash_in')?.id
        : this.accounts().find((account) => account.kind === 'bank')?.id;
    try {
      await firstValueFrom(
        this.api.chequeStatus(cheque.id, {
          status,
          accountId: cheque.accountId ?? this.chequeAccount() ?? fallback ?? undefined,
          date: tehranToday(),
        }),
      );
      this.cheques.set(await firstValueFrom(this.api.cheques()));
      this.accounts.set(await firstValueFrom(this.api.accounts()));
      if (this.selected()) await this.open(this.selected());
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
      this.moveAccount.set(accounts.find((account) => account.kind === 'petty')?.id ?? accounts[0]?.id ?? '');
      if (accounts[0]) await this.open(accounts[0].id);
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }
}
