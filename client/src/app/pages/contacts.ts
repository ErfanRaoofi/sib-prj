import { Component, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../api.service';
import { balanceWord, errorText, inputChecked, inputText, parseAmount, toman } from '../format';
import { formatJalali, tehranToday } from '../jalali';
import type { Account, Contact, ContactDetail } from '../models';
import { ToastService } from '../toast.service';

@Component({
  selector: 'app-contacts',
  template: `
    <header class="page-head">
      <h1>اشخاص</h1>
      <button type="button" class="btn btn-primary" (click)="openComposer()">شخص جدید</button>
    </header>
    <div class="chips" style="margin-bottom:12px">
      @for (item of filters; track item.id) {
        <button type="button" class="chip" [class.on]="role() === item.id" (click)="setRole(item.id)">{{ item.label }}</button>
      }
    </div>
    <section class="card">
      <div class="people">
        @for (person of people(); track person.id) {
          <button type="button" class="person" [class.on]="openId() === person.id" (click)="open(person.id)">
            <span>
              <strong>{{ person.name }}</strong>
              @if (person.phone) { <small dir="ltr">{{ person.phone }}</small> }
            </span>
            <b class="badge" [class.badge-rose]="person.balance > 0" [class.badge-amber]="person.balance < 0" [class.badge-slate]="person.balance === 0">
              {{ balanceWord(person.balance) }} {{ toman(abs(person.balance)) }}
            </b>
          </button>
        } @empty { <p class="empty">کسی در این فهرست نیست.</p> }
      </div>
    </section>

    @if (detail(); as item) {
      <div class="overlay" (click)="close()">
        <aside class="overlay-card stack" role="dialog" aria-modal="true" aria-labelledby="person-title" (click)="$event.stopPropagation()">
          <div class="page-head">
            <div>
              <h2 id="person-title">{{ item.name }}</h2>
              <p class="hint">{{ item.phone || 'بدون تلفن' }}</p>
            </div>
            <button type="button" class="btn" (click)="close()">بستن</button>
          </div>
          <article class="block">
            <span>مانده حساب</span>
            <b>{{ toman(abs(item.balance)) }}</b>
            <p class="hint">{{ balanceWord(item.balance) }}</p>
          </article>
          <form class="stack" (submit)="move($event)">
            <div class="seg slim">
              <button type="button" [class.on]="direction() === 'receipt'" (click)="direction.set('receipt')">دریافت</button>
              <button type="button" [class.on]="direction() === 'payment'" (click)="direction.set('payment')">پرداخت</button>
            </div>
            <div class="pair">
              <label class="field"><span>مبلغ</span><input [value]="amount()" (input)="amount.set(text($event))" inputmode="numeric" autocomplete="off"></label>
              <label class="field"><span>صندوق / بانک</span>
                <select [value]="accountId()" (change)="accountId.set(text($event))">
                  @for (account of accounts(); track account.id) { <option [value]="account.id">{{ account.name }}</option> }
                </select>
              </label>
            </div>
            <label class="field"><span>توضیح (اختیاری)</span><input [value]="note()" (input)="note.set(text($event))"></label>
            <button class="btn btn-primary" type="submit">ثبت</button>
          </form>
          <h3>ریز حساب</h3>
          <div class="table-wrap">
            <table>
              <thead><tr><th>تاریخ</th><th>شرح</th><th>مبلغ</th><th>مانده</th></tr></thead>
              <tbody>
                @for (line of item.ledger; track $index) {
                  <tr>
                    <td>{{ jalali(line.date) }}</td>
                    <td>{{ line.description }}</td>
                    <td>{{ line.amount > 0 ? 'بد' : 'بس' }} {{ toman(abs(line.amount)) }}</td>
                    <td>{{ balanceWord(line.running) }} {{ toman(abs(line.running)) }}</td>
                  </tr>
                } @empty { <tr><td colspan="4">گردشی ثبت نشده.</td></tr> }
              </tbody>
            </table>
          </div>
          <details class="fold">
            <summary>ویرایش مشخصات</summary>
            <form class="stack" (submit)="saveProfile($event)">
              <label class="field"><span>نام</span><input [value]="editName()" (input)="editName.set(text($event))"></label>
              <label class="field"><span>تلفن</span><input [value]="editPhone()" (input)="editPhone.set(text($event))"></label>
              <div class="chips">
                <label class="check"><input type="checkbox" [checked]="editOwner()" (change)="editOwner.set(checked($event))"> صاحب بار</label>
                <label class="check"><input type="checkbox" [checked]="editCustomer()" (change)="editCustomer.set(checked($event))"> مشتری</label>
                <label class="check"><input type="checkbox" [checked]="editPartner()" (change)="editPartner.set(checked($event))"> شریک</label>
              </div>
              <button class="btn" type="submit">ذخیره</button>
            </form>
          </details>
        </aside>
      </div>
    }

    @if (composer()) {
      <div class="scrim" (click)="composer.set(false)">
        <form class="modal stack" role="dialog" aria-modal="true" aria-labelledby="new-person" (click)="$event.stopPropagation()" (submit)="create($event)">
          <h2 id="new-person">شخص جدید</h2>
          <label class="field"><span>نام</span><input [value]="name()" (input)="name.set(text($event))"></label>
          <label class="field"><span>تلفن (اختیاری)</span><input [value]="phone()" (input)="phone.set(text($event))"></label>
          <div class="chips">
            <label class="check"><input type="checkbox" [checked]="isOwner()" (change)="isOwner.set(checked($event))"> صاحب بار</label>
            <label class="check"><input type="checkbox" [checked]="isCustomer()" (change)="isCustomer.set(checked($event))"> مشتری</label>
            <label class="check"><input type="checkbox" [checked]="isPartner()" (change)="isPartner.set(checked($event))"> شریک</label>
          </div>
          <button class="btn btn-primary" type="submit">ثبت شخص</button>
        </form>
      </div>
    }
  `,
})
export class ContactsPage {
  readonly people = signal<Contact[]>([]);
  readonly accounts = signal<Account[]>([]);
  readonly detail = signal<ContactDetail | null>(null);
  readonly openId = signal('');
  readonly role = signal('');
  readonly direction = signal<'receipt' | 'payment'>('receipt');
  readonly amount = signal('');
  readonly accountId = signal('');
  readonly note = signal('');
  readonly composer = signal(false);
  readonly name = signal('');
  readonly phone = signal('');
  readonly isOwner = signal(false);
  readonly isCustomer = signal(true);
  readonly isPartner = signal(false);
  readonly editName = signal('');
  readonly editPhone = signal('');
  readonly editOwner = signal(false);
  readonly editCustomer = signal(false);
  readonly editPartner = signal(false);
  readonly filters = [
    { id: '', label: 'همه' },
    { id: 'owner', label: 'صاحب بار' },
    { id: 'customer', label: 'مشتری' },
    { id: 'partner', label: 'شریک' },
  ];
  readonly toman = toman;
  readonly balanceWord = balanceWord;
  readonly jalali = formatJalali;
  readonly text = inputText;
  readonly checked = inputChecked;
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);

  constructor() {
    void this.reload();
  }

  abs(value: number): number {
    return Math.abs(value);
  }

  setRole(role: string): void {
    this.role.set(this.role() === role ? '' : role);
    void this.reload();
  }

  openComposer(): void {
    this.name.set('');
    this.phone.set('');
    this.isOwner.set(false);
    this.isCustomer.set(true);
    this.isPartner.set(false);
    this.composer.set(true);
  }

  close(): void {
    this.detail.set(null);
    this.openId.set('');
  }

  async open(id: string): Promise<void> {
    this.openId.set(id);
    try {
      const [person, accounts] = await Promise.all([
        firstValueFrom(this.api.contact(id)),
        this.accounts().length ? Promise.resolve(this.accounts()) : firstValueFrom(this.api.accounts()),
      ]);
      this.accounts.set(accounts);
      if (!this.accountId()) this.accountId.set(accounts.find((account) => account.kind === 'cash_in')?.id ?? accounts[0]?.id ?? '');
      this.fill(person);
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  async move(event: Event): Promise<void> {
    event.preventDefault();
    const item = this.detail();
    const amount = parseAmount(this.amount());
    if (!item || !amount || !this.accountId()) {
      this.toast.error('مبلغ و صندوق را وارد کنید');
      return;
    }
    try {
      const person = await firstValueFrom(
        this.api.ledgerMove(item.id, {
          direction: this.direction(),
          amount: Math.round(amount),
          accountId: this.accountId(),
          date: tehranToday(),
          description: this.note(),
        }),
      );
      this.amount.set('');
      this.note.set('');
      this.fill(person);
      this.toast.show('سند ثبت شد');
      await this.reload();
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  async create(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.name().trim()) {
      this.toast.error('نام را وارد کنید');
      return;
    }
    try {
      const person = await firstValueFrom(
        this.api.createContact({
          name: this.name(),
          phone: this.phone(),
          isOwner: this.isOwner(),
          isCustomer: this.isCustomer(),
          isPartner: this.isPartner(),
        }),
      );
      this.composer.set(false);
      this.toast.show('شخص ثبت شد');
      await this.reload();
      await this.open(person.id);
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  async saveProfile(event: Event): Promise<void> {
    event.preventDefault();
    const item = this.detail();
    if (!item || !this.editName().trim()) return;
    try {
      const person = await firstValueFrom(
        this.api.updateContact(item.id, {
          name: this.editName(),
          phone: this.editPhone(),
          note: item.note,
          isOwner: this.editOwner(),
          isCustomer: this.editCustomer(),
          isPartner: this.editPartner(),
        }),
      );
      this.fill(person);
      this.toast.show('مشخصات ذخیره شد');
      await this.reload();
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  private fill(person: ContactDetail): void {
    this.detail.set(person);
    this.editName.set(person.name);
    this.editPhone.set(person.phone);
    this.editOwner.set(person.isOwner);
    this.editCustomer.set(person.isCustomer);
    this.editPartner.set(person.isPartner);
  }

  private async reload(): Promise<void> {
    try {
      this.people.set(await firstValueFrom(this.api.contacts(this.role() || undefined)));
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }
}
