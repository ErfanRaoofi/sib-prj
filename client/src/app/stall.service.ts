import { Injectable, signal } from '@angular/core';
import { formatJalali, tehranToday, weekdayFa } from './jalali';
import type { Stall } from './models';

@Injectable({ providedIn: 'root' })
export class StallService {
  readonly name = signal('سیب');
  readonly sample = signal(false);
  readonly today = signal(`${weekdayFa(tehranToday())} ${formatJalali(tehranToday())}`);

  apply(stall: Stall): void {
    this.name.set(stall.stallName || 'سیب');
    this.sample.set(stall.sampleData);
  }
}
