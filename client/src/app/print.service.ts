import { Injectable, signal } from '@angular/core';
import type { Invoice, Safi } from './models';

@Injectable({ providedIn: 'root' })
export class PrintService {
  readonly invoice = signal<Invoice | null>(null);
  readonly safi = signal<Safi | null>(null);
  readonly mode = signal<'a5' | 'thermal'>('a5');

  openInvoice(doc: Invoice): void {
    this.safi.set(null);
    this.invoice.set(doc);
  }

  openSafi(doc: Safi): void {
    this.invoice.set(null);
    this.safi.set(doc);
  }

  close(): void {
    this.invoice.set(null);
    this.safi.set(null);
  }

  print(): void {
    setTimeout(() => window.print(), 40);
  }
}
