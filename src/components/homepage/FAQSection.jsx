import { useState, useId } from 'react';
import { motion } from 'motion/react';

const PANEL_EASE = [0.16, 1, 0.3, 1];
const EXPAND_SPRING = {
  type: 'spring',
  stiffness: 150,
  damping: 26,
  mass: 1.05,
};
const COLLAPSE_SPRING = {
  type: 'spring',
  stiffness: 190,
  damping: 30,
  mass: 1.1,
};

export const FAQSection = () => {
  const [openIndex, setOpenIndex] = useState(0);
  const listId = useId();

  const faqs = [
    {
      q: 'Does LifeLink show real-time live blood stock for blood banks?',
      a: 'LifeLink displays daily-synchronized blood unit stock updated at 03:30 AM IST alongside facility locations, verified contact numbers, operating timings (including 24x7 indicators), and component preparation capabilities across 6,500+ national records. Because physical inventory fluctuates continuously throughout the day, always contact the facility directly before visiting.',
    },
    {
      q: 'Can I both donate and request blood with one account?',
      a: 'Currently, you choose your role (Blood Donor, Blood Requester, or Camp Organizer) when registering on LifeLink. Any blood camp submitted by an organizer is reviewed and verified by an Admin before appearing publicly. A single unified account supporting both giving and requesting blood is on our product roadmap.',
    },
    {
      q: 'How does LifeLink match blood requests to donors?',
      a: 'When an urgent request is created, our system checks biological compatibility (ABO and Rh factor matrices), geographical city vicinity, and donor availability status, while strictly enforcing the standard 90-day medical cool-down interval.',
    },
    {
      q: 'Where do the blood bank records come from?',
      a: 'Our dataset contains over 6,500+ catalogued blood centers, Red Cross chapters, charitable institutions, and authorized hospital transfusion centers across 28 States + 8 Union Territories (36 total).',
    },
    {
      q: 'Is my personal contact information publicly visible?',
      a: 'No. Your phone number, email, and exact location are never exposed to public search or unauthenticated visitors. Our database is secured by Postgres Row Level Security (RLS) policies.',
    },
    {
      q: 'What are the general eligibility criteria to donate blood?',
      a: 'Voluntary donors should be between 18 and 65 years old, weigh at least 45 kg (50 kg for apheresis platelets), be in good general health, and have completed a minimum 90-day recovery interval since their previous whole-blood donation.',
    },
    {
      q: 'Is there any fee or financial transaction involved?',
      a: 'No. LifeLink is a strictly non-commercial, voluntary public health initiative. Blood donation is voluntary, and no payments or fees are ever requested or facilitated by our platform.',
    },
  ];

  const toggleFAQ = (idx) => {
    setOpenIndex(openIndex === idx ? null : idx);
  };

  return (
    <section id="faq" className="relative py-[clamp(4rem,5vw+2rem,7rem)] border-t border-[var(--border-subtle)]">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-14">
          <h2 className="text-[clamp(1.75rem,2.5vw+0.75rem,2.75rem)] font-semibold text-[var(--text-primary)] tracking-tight mb-4">
            Frequently asked questions
          </h2>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
            Clear, transparent answers about how LifeLink operates, directory data, and voluntary participation.
          </p>
        </div>

        {/* Accordion Container */}
        <div className="space-y-3.5">
          {faqs.map((faq, idx) => {
            const isOpen = openIndex === idx;
            const triggerId = `${listId}-faq-${idx}-trigger`;
            const panelId = `${listId}-faq-${idx}-panel`;

            return (
              <div
                key={idx}
                className={`bg-[var(--bg-surface)] rounded-2xl border transition-colors duration-200 overflow-hidden ${
                  isOpen ? 'border-[var(--color-primary)]' : 'border-[var(--border-subtle)] hover:border-[var(--border-medium)]'
                }`}
              >
                <button
                  type="button"
                  id={triggerId}
                  onClick={() => toggleFAQ(idx)}
                  className="w-full py-4 sm:py-5 px-5 sm:px-8 text-left flex items-center justify-between gap-4 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] rounded-2xl cursor-pointer"
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                >
                  <span className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                    {faq.q}
                  </span>
                  <div
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full border flex items-center justify-center flex-shrink-0 transition-colors duration-200 ${
                      isOpen
                        ? 'bg-[var(--color-primary)] text-[var(--text-inverse)] border-transparent'
                        : 'bg-[var(--bg-surface-secondary)] text-[var(--text-muted)] border-[var(--border-subtle)]'
                    }`}
                  >
                    <svg
                      className={`w-3.5 h-3.5 sm:w-4 sm:h-4 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7" />
                    </svg>
                  </div>
                </button>

                <motion.div
                  animate={{ height: isOpen ? 'auto' : 0 }}
                  aria-labelledby={triggerId}
                  className="overflow-hidden"
                  id={panelId}
                  initial={false}
                  role="region"
                  transition={{
                    height: isOpen ? EXPAND_SPRING : COLLAPSE_SPRING,
                  }}
                >
                  <motion.div
                    animate={{
                      opacity: isOpen ? 1 : 0,
                      y: isOpen ? 0 : -6,
                    }}
                    aria-hidden={!isOpen}
                    className="px-5 sm:px-8 pb-5 pt-1 text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed border-t border-[var(--border-subtle)]"
                    inert={isOpen ? undefined : true}
                    initial={false}
                    transition={{
                      opacity: {
                        duration: isOpen ? 0.38 : 0.2,
                        ease: PANEL_EASE,
                        delay: isOpen ? 0.06 : 0,
                      },
                      y: isOpen ? EXPAND_SPRING : COLLAPSE_SPRING,
                    }}
                  >
                    {faq.a}
                  </motion.div>
                </motion.div>
              </div>
            );
          })}
        </div>

      </div>
    </section>
  );
};
