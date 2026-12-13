import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../api.service';
import { balanceWord, errorText, toman } from '../format';
import type { Contact } from '../models';
import { ToastService } from '../toast.service';

@Component({
  selector: 'app-contacts',
  imports: [RouterLink],
  template: `
    <header class="page-head">
      <div>
        <h1>اشخاص و حساب‌ها</h1>
        <p class="lede">صاحب بار، مشتری و شریک با مانده زنده.</p>
      </div>
    </header>
    <div class="seg" style="margin-bottom:12px">
      @for (item of filters; track item.id) {
        <button type="button" [class.on]="role() === item.id" (click)="setRole(item.id)">{{ item.label }}</button>
      }
    </div>
    <div class="grid grid-2">
      <article class="card">
        @for (person of people(); track person.id) {
          <a class="row" [routerLink]="['/contacts', person.id]">
            <span>{{ person.name }}<br><small class="muted" dir="ltr">{{ person.phone }}</small></span>
            <b [class.badge]="true" [class.badge-rose]="person.balance > 0" [class.badge-amber]="person.balance < 0" [class.badge-slate]="person.balance === 0">
              {{ balanceWord(person.balance) }} {{ toman(Math.abs(person.balance)) }}
            </b>
          </a>
        } @empty { <p class="empty">کسی در این فهرست نیست.</p> }
      </article>
      <form class="card grid" (submit)="save($event)">
        <h2>شخص جدید</h2>
        <label class="field"><span>نام</span><input [value]="name()" (input)="name.set(text($event))"></label>
        <label class="field"><span>تلفن</span><input [value]="phone()" (input)="phone.set(text($event))"></label>
        <label class="check"><input type="checkbox" [checked]="isOwner()" (change)="isOwner.set(checked($event))"> صاحب بار</label>
        <label class="check"><input type="checkbox" [checked]="isCustomer()" (change)="isCustomer.set(checked($event))"> مشتری</label>
        <label class="check"><input type="checkbox" [checked]="isPartner()" (change)="isPartner.set(checked($event))"> شریک</label>
        <button class="btn btn-primary" type="submit">ثبت شخص</button>
      </form>
    </div>
  `,
})
export class ContactsPage {
  readonly people = signal<Contact[]>([]);
  readonly role = signal('');
  readonly name = signal('');
  readonly phone = signal('');
  readonly isOwner = signal(false);
  readonly isCustomer = signal(true);
  readonly isPartner = signal(false);
  readonly filters = [
    { id: '', label: 'همه' },
    { id: 'owner', label: 'صاحب بار' },
    { id: 'customer', label: 'مشتری' },
    { id: 'partner', label: 'شریک' },
  ];
  readonly toman = toman;
  readonly balanceWord = balanceWord;
  readonly Math = Math;
  private readonly api = inject(ApiService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  constructor() {
    void this.reload();
  }

  setRole(role: string): void {
    this.role.set(role);
    void this.reload();
  }

  text(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  async save(event: Event): Promise<void> {
    event.preventDefault();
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
      this.toast.show('شخص ثبت شد');
      await this.router.navigate(['/contacts', person.id]);
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }

  private async reload(): Promise<void> {
    try {
      this.people.set(await firstValueFrom(this.api.contacts(this.role() || undefined)));
    } catch (error) {
      this.toast.error(errorText(error));
    }
  }
}
