import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type {
  Account,
  Cheque,
  Contact,
  ContactDetail,
  Dashboard,
  Invoice,
  Load,
  Product,
  Safi,
  Sale,
  Stall,
  Txn,
} from './models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  dashboard() {
    return this.http.get<Dashboard>('/api/dashboard');
  }

  loads(status?: string) {
    return this.http.get<Load[]>('/api/loads', { params: status ? { status } : {} });
  }

  load(id: string) {
    return this.http.get<Load>(`/api/loads/${id}`);
  }

  createLoad(body: unknown) {
    return this.http.post<Load>('/api/loads', body);
  }

  updateLoad(id: string, body: unknown) {
    return this.http.patch<Load>(`/api/loads/${id}`, body);
  }

  removeLoad(id: string) {
    return this.http.delete(`/api/loads/${id}`);
  }

  advance(id: string, body: unknown) {
    return this.http.post<Load>(`/api/loads/${id}/advance`, body);
  }

  closeLoad(id: string, body: unknown) {
    return this.http.post<Load>(`/api/loads/${id}/close`, body);
  }

  carryLoad(id: string, body: unknown) {
    return this.http.post<Load>(`/api/loads/${id}/carry`, body);
  }

  safi(id: string) {
    return this.http.get<Safi>(`/api/loads/${id}/safi`);
  }

  settle(id: string, body: unknown) {
    return this.http.post<Safi>(`/api/loads/${id}/settle`, body);
  }

  sales(date?: string) {
    return this.http.get<Sale[]>('/api/sales', { params: date ? { date } : {} });
  }

  createSale(body: unknown) {
    return this.http.post<Sale>('/api/sales', body);
  }

  removeSale(id: string) {
    return this.http.delete(`/api/sales/${id}`);
  }

  invoice(id: string) {
    return this.http.get<Invoice>(`/api/sales/${id}/invoice`);
  }

  contacts(role?: string) {
    return this.http.get<Contact[]>('/api/contacts', { params: role ? { role } : {} });
  }

  contact(id: string) {
    return this.http.get<ContactDetail>(`/api/contacts/${id}`);
  }

  createContact(body: unknown) {
    return this.http.post<ContactDetail>('/api/contacts', body);
  }

  updateContact(id: string, body: unknown) {
    return this.http.patch<ContactDetail>(`/api/contacts/${id}`, body);
  }

  ledgerMove(id: string, body: unknown) {
    return this.http.post<ContactDetail>(`/api/contacts/${id}/entries`, body);
  }

  accounts() {
    return this.http.get<Account[]>('/api/accounts');
  }

  createAccount(body: unknown) {
    return this.http.post<Account[]>('/api/accounts', body);
  }

  txns(id: string) {
    return this.http.get<Txn[]>(`/api/accounts/${id}/txns`);
  }

  transfer(body: unknown) {
    return this.http.post<Account[]>('/api/transfers', body);
  }

  accountMove(body: unknown) {
    return this.http.post<Account[]>('/api/account-moves', body);
  }

  cheques() {
    return this.http.get<Cheque[]>('/api/cheques');
  }

  createCheque(body: unknown) {
    return this.http.post<Cheque>('/api/cheques', body);
  }

  chequeStatus(id: string, body: unknown) {
    return this.http.patch<Cheque>(`/api/cheques/${id}`, body);
  }

  settings() {
    return this.http.get<Stall>('/api/settings');
  }

  saveSettings(body: unknown) {
    return this.http.patch<Stall>('/api/settings', body);
  }

  products() {
    return this.http.get<Product[]>('/api/products');
  }

  createProduct(body: unknown) {
    return this.http.post<Product>('/api/products', body);
  }

  updateProduct(id: string, body: unknown) {
    return this.http.patch<Product>(`/api/products/${id}`, body);
  }

  removeProduct(id: string) {
    return this.http.delete(`/api/products/${id}`);
  }

  backup() {
    return this.http.get<Record<string, unknown>>('/api/backup');
  }

  importBackup(body: unknown) {
    return this.http.post('/api/backup/import', body);
  }

  clearSample() {
    return this.http.post('/api/settings/clear-sample', {});
  }

  resetSample() {
    return this.http.post('/api/settings/reset-sample', {});
  }
}
