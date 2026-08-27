import { useState, useEffect } from 'react';
import './homepage.css';
import { supabase } from '../lib/supabaseClient';

// Homepage Components (§7)
import { HomeNav } from '../components/homepage/HomeNav';
import { Hero } from '../components/homepage/Hero';
import { StatsStrip } from '../components/homepage/StatsStrip';
import { NetworkSection } from '../components/homepage/NetworkSection';
import { IndividualSection } from '../components/homepage/IndividualSection';
import { HowItWorks } from '../components/homepage/HowItWorks';
import { SmartMatching } from '../components/homepage/SmartMatching';
import { HospitalNetwork } from '../components/homepage/HospitalNetwork';
import { TrustSection } from '../components/homepage/TrustSection';
import { ImpactSection } from '../components/homepage/ImpactSection';
import { FAQSection } from '../components/homepage/FAQSection';
import { FinalCTA } from '../components/homepage/FinalCTA';
import { HomeFooter } from '../components/homepage/HomeFooter';

export const HomePage = () => {
  const [stats, setStats] = useState({
    verified_hospitals: 0,
    registered_donors: 0,
    total_requests: 0,
    requests_fulfilled: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchPublicStats = async () => {
      try {
        setLoading(true);
        // Safely call RPC function returning aggregate statistics
        // (bypasses RLS table restrictions safely without exposing personal data)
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
    <div className="homepage-root min-h-screen selection:bg-[#C8102E] selection:text-white flex flex-col justify-between overflow-x-hidden">
      {/* 0. Top Navigation */}
      <HomeNav />

      {/* Main Content Sections */}
      <main className="flex-1 w-full">
        {/* 1. Hero Section */}
        <Hero />

        {/* 2. Stats Strip */}
        <StatsStrip stats={stats} loading={loading} />

        {/* 3. India Network Map Section */}
        <NetworkSection stats={stats} />

        {/* 4. Individual Account Dual Paths Section */}
        <IndividualSection />

        {/* 5. 5-Step How It Works Timeline */}
        <HowItWorks />

        {/* 6. Smart Matching Factual Criteria */}
        <SmartMatching />

        {/* 7. Hospital Verified Network Section */}
        <HospitalNetwork stats={stats} />

        {/* 8. Trust, Security & RLS Pillars */}
        <TrustSection />

        {/* 9. Community Real-Time Impact Section */}
        <ImpactSection stats={stats} loading={loading} />

        {/* 10. Frequently Asked Questions Accordion */}
        <FAQSection />

        {/* 11. Final Call To Action */}
        <FinalCTA />
      </main>

      {/* 12. Footer */}
      <HomeFooter />
    </div>
  );
};
