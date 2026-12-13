import { Component, computed, effect, input, output, signal, untracked } from '@angular/core';

export interface PickItem {
  id: string;
  name: string;
  hint?: string;
}

@Component({
  selector: 'app-pick',
  template: `
    <div class="pick-box">
      <input
        [attr.aria-label]="placeholder()"
        [placeholder]="placeholder()"
        [value]="query()"
        (input)="onInput($event)"
        (focus)="open.set(true)"
        (blur)="onBlur()"
        (keydown.enter)="onEnter($event)"
        autocomplete="off"
        autocapitalize="off"
      />
      @if (open() && (shown().length || canCreate())) {
        <div class="pick-menu" role="listbox">
          @for (item of shown(); track item.id) {
            <button type="button" (pointerdown)="choose(item, $event)">
              <span>{{ item.name }}</span>
              @if (item.hint) { <small>{{ item.hint }}</small> }
            </button>
          }
          @if (canCreate()) {
            <button type="button" class="pick-create" (pointerdown)="make($event)">افزودن «{{ query().trim() }}»</button>
          }
        </div>
      }
    </div>
  `,
})
export class Pick {
  readonly items = input<PickItem[]>([]);
  readonly value = input('');
  readonly placeholder = input('جستجو');
  readonly creatable = input(false);
  readonly picked = output<string>();
  readonly create = output<string>();
  readonly query = signal('');
  readonly open = signal(false);
  private appliedId: string | null = null;

  readonly shown = computed(() => {
    const query = this.query().trim();
    const items = this.items();
    const matched = query ? items.filter((item) => item.name.includes(query)) : items;
    return matched.slice(0, 6);
  });

  readonly canCreate = computed(() => {
    const query = this.query().trim();
    if (!this.creatable() || query.length < 2) return false;
    return !this.items().some((item) => item.name.trim() === query);
  });

  constructor() {
    effect(() => {
      const id = this.value();
      const items = this.items();
      untracked(() => {
        if (id === this.appliedId) return;
        const name = id ? items.find((item) => item.id === id)?.name : '';
        if (id && !name) return;
        this.appliedId = id;
        this.query.set(name ?? '');
      });
    });
  }

  onInput(event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.query.set(text);
    this.open.set(true);
    const selected = this.items().find((item) => item.id === this.value());
    if (this.value() && (!selected || selected.name !== text)) {
      this.appliedId = '';
      this.picked.emit('');
    }
  }

  onEnter(event: Event): void {
    event.preventDefault();
    if (this.canCreate() && this.shown().length === 0) {
      this.create.emit(this.query().trim());
      this.open.set(false);
      return;
    }
    const first = this.shown()[0];
    if (first) this.choose(first, event);
  }

  onBlur(): void {
    setTimeout(() => {
      this.open.set(false);
      const selected = this.items().find((item) => item.id === this.value());
      if (selected) this.query.set(selected.name);
      else if (!this.value() && !this.creatable()) this.query.set('');
    }, 160);
  }

  choose(item: PickItem, event: Event): void {
    event.preventDefault();
    this.query.set(item.name);
    this.open.set(false);
    this.appliedId = item.id;
    this.picked.emit(item.id);
  }

  make(event: Event): void {
    event.preventDefault();
    const name = this.query().trim();
    if (!name) return;
    this.open.set(false);
    this.create.emit(name);
  }
}
