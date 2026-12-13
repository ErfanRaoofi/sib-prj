import { Routes } from '@angular/router';
import { ContactDetailPage } from './pages/contact-detail';
import { ContactsPage } from './pages/contacts';
import { DashboardPage } from './pages/dashboard';
import { LoadDetailPage } from './pages/load-detail';
import { LoadFormPage } from './pages/load-form';
import { LoadsPage } from './pages/loads';
import { SafiPage } from './pages/safi';
import { SalesPage } from './pages/sales';
import { SettingsPage } from './pages/settings';
import { TreasuryPage } from './pages/treasury';

export const routes: Routes = [
  { path: '', component: DashboardPage },
  { path: 'loads/new', component: LoadFormPage },
  { path: 'loads/:id', component: LoadDetailPage },
  { path: 'loads', component: LoadsPage },
  { path: 'sales', component: SalesPage },
  { path: 'safi/:id', component: SafiPage },
  { path: 'safi', component: SafiPage },
  { path: 'contacts/:id', component: ContactDetailPage },
  { path: 'contacts', component: ContactsPage },
  { path: 'treasury', component: TreasuryPage },
  { path: 'settings', component: SettingsPage },
  { path: '**', redirectTo: '' },
];
