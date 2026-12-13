import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { PAY_LABEL, kilo, plain, toman } from './format';
import { formatJalali } from './jalali';
import { PrintService } from './print.service';
import { StallService } from './stall.service';
import { ToastService } from './toast.service';

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
}

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './app.html',
})
export class App {
  readonly stall = inject(StallService);
  readonly toast = inject(ToastService);
  readonly print = inject(PrintService);
  readonly toman = toman;
  readonly kilo = kilo;
  readonly plain = plain;
  readonly payLabel = PAY_LABEL;
  readonly jalali = formatJalali;
  readonly more = signal(false);
  readonly installEvent = signal<InstallPrompt | null>(null);
  readonly ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  readonly standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  private readonly api = inject(ApiService);

  constructor() {
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      this.installEvent.set(event as InstallPrompt);
    });
    void this.loadStall();
  }

  async install(): Promise<void> {
    const event = this.installEvent();
    if (!event) return;
    await event.prompt();
    this.installEvent.set(null);
  }

  async copySms(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.toast.show('متن پیامک صافی کپی شد');
    } catch {
      this.toast.error('کپی متن پیامک ممکن نشد');
    }
  }

  private async loadStall(): Promise<void> {
    try {
      this.stall.apply(await firstValueFrom(this.api.settings()));
    } catch {
      // The shell still shows today's date if the API is briefly unavailable.
    }
  }
}
