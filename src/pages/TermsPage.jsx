import { Navbar } from '../components/common/Navbar';
import { HomeFooter } from '../components/homepage/HomeFooter';

export const TermsPage = () => (
  <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col justify-between">
    <div>
      <Navbar />
      <main className="max-w-3xl mx-auto px-6 py-16 sm:py-24">
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight mb-6">Terms of Use</h1>
        <p className="text-sm text-[var(--text-muted)] mb-6">Effective: 2026-09-11</p>
        <div className="space-y-6 text-[var(--text-secondary)] text-sm leading-relaxed">
          <p>LifeLink is a voluntary blood donation coordination platform built for public health. Users agree to provide accurate information (blood group, city, age, pledge confirmation) and to use the platform for legitimate donation coordination only.</p>
          <h2 className="text-lg font-bold text-[var(--text-primary)] mt-8">Role Obligations</h2>
          <p>Donors maintain accurate availability and donation records. Requesters create blood requests linked to verified blood-bank facilities. Organizers submit accurate camp information. Super admins manage platform oversight.</p>
          <h2 className="text-lg font-bold text-[var(--text-primary)] mt-8">Directory Disclaimer</h2>
          <p>The national blood-bank directory provides facility locations, contact information, and daily-synchronized blood unit stock updated at 03:30 AM IST. Physical blood inventory must be confirmed directly with the facility before traveling.</p>
          <p>LifeLink reserves the right to update these terms and to restrict access to users who violate platform rules.</p>
        </div>
      </main>
    </div>
    <HomeFooter />
  </div>
);
