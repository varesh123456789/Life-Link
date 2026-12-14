import { useState, useEffect, lazy, Suspense } from 'react';
import { supabase } from '../lib/supabaseClient';

// Homepage Components
import { HomeNav } from '../components/homepage/HomeNav';
import { Hero } from '../components/homepage/Hero';
import { ServicesSection } from '../components/homepage/ServicesSection';
import { BloodCompatibility } from '../components/homepage/BloodCompatibility';
import { TrustSection } from '../components/homepage/TrustSection';
import { FAQSection } from '../components/homepage/FAQSection';
import { FinalCTA } from '../components/homepage/FinalCTA';
import { HomeFooter } from '../components/homepage/HomeFooter';
import { FloatingPathsBackdrop } from '../components/common/FloatingPaths';

const NetworkSection = lazy(() =>
  import('../components/homepage/NetworkSection').then((m) => ({ default: m.NetworkSection }))
);

export const HomePage = () => {
  const [stats, setStats] = useState({
    verified_hospitals: 0,
    registered_donors: 0,
    total_requests: 0,
    requests_fulfilled: 0,
  });
  const [loading, setLoading] = useState(true);
  const bloodBankTotal = 6552;

  useEffect(() => {
    const fetchPublicStats = async () => {
      try {
        setLoading(true);
        // Safely call RPC function returning aggregate statistics
        const { data, error } = await supabase.rpc('get_public_stats');

        if (error) {
          console.error('Error fetching public stats:', error);
          return;
        }

        if (data) {
          const statsRow = Array.isArray(data) ? data[0] : data;
          setStats({
            verified_hospitals: Number(statsRow.verified_hospitals) || 0,
            registered_donors: Number(statsRow.registered_donors) || 0,
            total_requests: Number(statsRow.total_requests) || 0,
            requests_fulfilled: Number(statsRow.requests_fulfilled) || 0,
          });
        }
      } catch (err) {
        console.error('Unexpected error fetching public stats:', err);
      } finally {
        setLoading(false);
      }
    };

    fetchPublicStats();
  }, []);

  return (
    <div className="relative min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] selection:bg-[var(--color-primary)] selection:text-[var(--text-inverse)] flex flex-col justify-between overflow-x-hidden w-full">
      {/* Subtle fixed ambient background lines */}
      <FloatingPathsBackdrop variant="ambient" fadeStart="82%" />

      {/* 0. Top Navigation */}
      <HomeNav />

      {/* Main Content Area - Single semantic <main> container (relative without z-index so modals escape freely) */}
      <main id="main-content" tabIndex="-1" className="relative flex-1 w-full focus:outline-none overflow-x-hidden">
        {/* 1. Hero Section - Phase 1 Direction & Visual */}
        <Hero stats={stats} bloodBankTotal={bloodBankTotal} loading={loading} />

        {/* 2. Phase 1 Core Services (6 Services Cards) */}
        <ServicesSection />

        {/* 3. Blood Bank Directory & India Network Map Section (code-split below fold) */}
        <Suspense fallback={<div className="max-w-content-fluid mx-auto px-6 py-16 text-center text-xs text-[var(--text-muted)]">Loading blood bank network map…</div>}>
          <NetworkSection stats={stats} />
        </Suspense>

        {/* 4. Blood Group Compatibility Selector */}
        <BloodCompatibility />

        {/* 5. Trust, Security & RLS Pillars */}
        <TrustSection />

        {/* 6. Frequently Asked Questions Accordion */}
        <FAQSection />

        {/* 7. Final Call To Action */}
        <FinalCTA />
      </main>

      {/* 8. Footer */}
      <HomeFooter />
    </div>
  );
};
