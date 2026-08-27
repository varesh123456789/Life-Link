import { useState } from 'react';

export const FAQSection = () => {
  const [openIndex, setOpenIndex] = useState(0);

  const faqs = [
    {
      q: 'Can I both donate and request blood with one account?',
      a: 'Right now, you choose a role — Donor, Requester, or Hospital Admin — when you sign up. A single account that supports both giving and requesting blood is on our product roadmap. In the meantime, if your household needs both capabilities, you can register dedicated accounts.',
    },
    {
      q: 'How does LifeLink match blood requests to donors?',
      a: 'Our system filters voluntary donors based on biological compatibility (ABO and Rh factor matrices), geographical city vicinity, and real-time availability status. It also respects the standard 90-day medical cool-down interval since your last verified donation.',
    },
    {
      q: 'How do hospitals get verified on the platform?',
      a: 'Healthcare facilities must register with an authorized hospital administrator account, submitting their institutional name, city, address, and medical license number. Super-administrators manually review and approve each facility before it can coordinate matches.',
    },
    {
      q: 'Is my personal contact information publicly visible?',
      a: 'No. Your phone number, email, and exact location are never exposed to public search or unauthenticated visitors. Our database is protected by Postgres Row Level Security (RLS) policies, allowing contact details to be shared only when a request match is accepted.',
    },
    {
      q: 'What are the general eligibility criteria to donate blood?',
      a: 'Generally, voluntary donors should be between 18 and 65 years old, weigh at least 50 kg (110 lbs), be in good general health, and have completed a minimum 90-day recovery interval since their previous whole-blood donation.',
    },
    {
      q: 'Is there any fee or financial transaction involved?',
      a: 'No. LifeLink is a community-driven, non-commercial public health initiative. Blood donation is strictly voluntary, and no payments or fees are ever requested or facilitated by our platform.',
    },
  ];

  const toggleFAQ = (idx) => {
    setOpenIndex(openIndex === idx ? null : idx);
  };

  return (
    <section id="faq" className="py-24 bg-[#0D1013] relative overflow-hidden border-t border-white/5">
      {/* Glow accent */}
      <div className="absolute top-1/2 left-1/4 w-[500px] h-[500px] bg-[#C8102E]/5 rounded-full blur-[150px] pointer-events-none" />

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#14171A] border border-white/10 text-xs font-bold uppercase tracking-wider text-[#E21A3A] mb-4">
            <span>Got Questions?</span>
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight homepage-heading mb-4">
            Frequently Asked Questions.
          </h2>
          <p className="text-base sm:text-lg text-[#C8CDD2] leading-relaxed">
            Clear, transparent answers about how LifeLink operates, data safety, and voluntary participation.
          </p>
        </div>

        {/* Accordion Container */}
        <div className="space-y-4">
          {faqs.map((faq, idx) => {
            const isOpen = openIndex === idx;

            return (
              <div
                key={idx}
                className={`bg-[#14171A] rounded-2xl border transition-all duration-200 overflow-hidden ${
                  isOpen ? 'border-[#E21A3A]/40 shadow-lg shadow-[#C8102E]/10' : 'border-white/10 hover:border-white/20'
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleFAQ(idx)}
                  className="w-full py-5 px-6 sm:px-8 text-left flex items-center justify-between gap-4 focus:outline-none focus:ring-2 focus:ring-[#E21A3A] rounded-2xl"
                  aria-expanded={isOpen}
                >
                  <span className="text-base sm:text-lg font-bold text-white homepage-heading">
                    {faq.q}
                  </span>
                  <div
                    className={`w-8 h-8 rounded-full bg-[#191D21] border border-white/10 flex items-center justify-center flex-shrink-0 transition-transform duration-200 ${
                      isOpen ? 'rotate-180 bg-[#C8102E] text-white border-transparent' : 'text-[#7F878F]'
                    }`}
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" />
                    </svg>
                  </div>
                </button>

                {isOpen && (
                  <div className="px-6 sm:px-8 pb-6 pt-1 text-sm sm:text-base text-[#C8CDD2] leading-relaxed border-t border-white/5 animate-in fade-in duration-200">
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>

      </div>
    </section>
  );
};
