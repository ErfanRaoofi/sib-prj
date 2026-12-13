import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly items = signal<{ id: number; text: string; kind: 'ok' | 'err' }[]>([]);
  private next = 0;

  show(text: string, kind: 'ok' | 'err' = 'ok'): void {
    const id = ++this.next;
    this.items.update((items) => [...items, { id, text, kind }]);
    setTimeout(() => this.dismiss(id), 3800);
  }

  error(text: string): void {
    this.show(text, 'err');
  }

  dismiss(id: number): void {
    this.items.update((items) => items.filter((item) => item.id !== id));
  }
}
