import { useEffect } from 'react';
import { Navbar } from '../components/common/Navbar';
import { HomeFooter } from '../components/homepage/HomeFooter';

export const PrivacyPage = () => {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col justify-between">
      <div>
        <Navbar />
        <main className="max-w-3xl mx-auto px-6 py-16 sm:py-24">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight mb-6">Privacy Policy</h1>
          <p className="text-sm text-[var(--text-muted)] mb-6">Effective: 2026-09-11</p>
          <div className="space-y-6 text-[var(--text-secondary)] text-sm leading-relaxed">
            <p>LifeLink respects user privacy. This platform collects only the data required to coordinate voluntary blood donation: name, email, phone, city, blood group, donation history, and request information submitted by requesters.</p>
            <h2 className="text-lg font-bold text-[var(--text-primary)] mt-8">Data Use</h2>
            <p>Data is used solely to match donors with compatible blood requests, manage blood donation camps, and deliver pledge certificates. Donor phone numbers are revealed only after a donor accepts a match.</p>
            <h2 className="text-lg font-bold text-[var(--text-primary)] mt-8">Public Directory</h2>
            <p>The blood-bank directory (4,615+ records) is drawn from official public health records and does not expose private donor or requester information.</p>
            <p>For questions: contact the LifeLink team.</p>
          </div>
        </main>
      </div>
      <HomeFooter />
    </div>
  );
};
