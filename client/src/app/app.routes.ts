import { Routes } from '@angular/router';
import { ContactsPage } from './pages/contacts';
import { SettingsPage } from './pages/settings';
import { TreasuryPage } from './pages/treasury';
import { WorkspacePage } from './pages/workspace';

export const routes: Routes = [
  { path: '', component: WorkspacePage },
  { path: 'contacts', component: ContactsPage },
  { path: 'treasury', component: TreasuryPage },
  { path: 'settings', component: SettingsPage },
  { path: 'loads/new', redirectTo: '/' },
  { path: 'loads/:id', redirectTo: '/' },
  { path: 'loads', redirectTo: '/' },
  { path: 'sales', redirectTo: '/' },
  { path: 'safi/:id', redirectTo: '/' },
  { path: 'safi', redirectTo: '/' },
  { path: 'contacts/:id', redirectTo: '/contacts' },
  { path: '**', redirectTo: '/' },
];
