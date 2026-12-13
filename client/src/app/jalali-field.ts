import { Component, effect, input, output, signal, untracked } from '@angular/core';
import { MONTHS, formatJalali, monthLength, partsOf, saturdayOffset, tehranToday, toIso } from './jalali';
import { plain } from './format';

@Component({
  selector: 'app-jalali-field',
  template: `
    <button type="button" class="field-btn" (click)="open.set(!open())">
      {{ value() ? label() : 'انتخاب تاریخ' }}
    </button>
    @if (open()) {
      <div class="cal">
        <div class="cal-head">
          <button type="button" (click)="shift(-1)" aria-label="ماه قبل">‹</button>
          <strong>{{ monthName() }} {{ yearText() }}</strong>
          <button type="button" (click)="shift(1)" aria-label="ماه بعد">›</button>
        </div>
        <div class="cal-week">
          @for (name of week; track name) { <span>{{ name }}</span> }
        </div>
        <div class="cal-grid">
          @for (cell of cells(); track $index) {
            @if (cell) {
              <button type="button" [class.on]="cell === selectedDay()" (click)="pick(cell)">{{ plain(cell) }}</button>
            } @else {
              <span></span>
            }
          }
        </div>
        <button type="button" (click)="today()">امروز</button>
      </div>
    }
  `,
})
export class JalaliField {
  readonly value = input('');
  readonly valueChange = output<string>();
  readonly open = signal(false);
  readonly viewYear = signal(1405);
  readonly viewMonth = signal(1);
  readonly cells = signal<(number | null)[]>([]);
  readonly week = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];
  readonly plain = plain;

  constructor() {
    effect(() => {
      const iso = this.value() || tehranToday();
      const parts = partsOf(iso);
      untracked(() => {
        this.viewYear.set(parts.jy);
        this.viewMonth.set(parts.jm);
        this.rebuild();
      });
    });
  }

  label(): string {
    return formatJalali(this.value());
  }

  monthName(): string {
    return MONTHS[this.viewMonth() - 1] ?? '';
  }

  yearText(): string {
    return plain(this.viewYear());
  }

  selectedDay(): number | null {
    if (!this.value()) return null;
    const parts = partsOf(this.value());
    if (parts.jy === this.viewYear() && parts.jm === this.viewMonth()) return parts.jd;
    return null;
  }

  shift(delta: number): void {
    let month = this.viewMonth() + delta;
    let year = this.viewYear();
    if (month < 1) {
      month = 12;
      year -= 1;
    }
    if (month > 12) {
      month = 1;
      year += 1;
    }
    this.viewYear.set(year);
    this.viewMonth.set(month);
    this.rebuild();
  }

  pick(day: number): void {
    this.valueChange.emit(toIso(this.viewYear(), this.viewMonth(), day));
    this.open.set(false);
  }

  today(): void {
    this.valueChange.emit(tehranToday());
    this.open.set(false);
  }

  private rebuild(): void {
    const year = this.viewYear();
    const month = this.viewMonth();
    const blanks = Array.from({ length: saturdayOffset(year, month) }, () => null);
    const days = Array.from({ length: monthLength(year, month) }, (_, index) => index + 1);
    this.cells.set([...blanks, ...days]);
  }
}
