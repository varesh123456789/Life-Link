import { useNavigate } from 'react-router-dom';
import { useHomeNav } from './useHomeNav';

export const ServicesSection = () => {
  const { isLoggedIn, handleDashboard, handleFindBlood, handleBecomeDonor, handleBloodCamps, handleCreateCamp } = useHomeNav();
  const navigate = useNavigate();

  const handleDirectoryClick = () => {
    const target = document.querySelector('#blood-bank-directory') || document.querySelector('#network');
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const services = [
    {
      id: 'find-blood',
      title: 'Find Blood',
      highlight: false,
      badge: 'Immediate Need',
      description: 'Search for compatible blood resources based on your hospital location and urgency requirement.',
      ctaText: 'Search Resources',
      action: handleFindBlood,
      iconColor: 'text-[var(--color-primary)]',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
          <path d="M11 8v6m-3-3h6" />
        </svg>
      ),
    },
    {
      id: 'directory',
      title: 'Blood Bank Directory',
      highlight: true,
      badge: '4,600+ Real Records',
      description: 'Explore verified state and district blood bank facilities across India with addresses, service hours, and contact numbers.',
      ctaText: 'Explore Directory',
      action: handleDirectoryClick,
      iconColor: 'text-[var(--color-success)]',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 21h18" />
          <path d="M5 21V7l7-4 7 4v14" />
          <path d="M9 11h6" />
          <path d="M12 8v6" />
        </svg>
      ),
    },
    {
      id: 'request-blood',
      title: 'Request Blood',
      highlight: false,
      badge: 'Urgent & Planned',
      description: 'Create a blood requirement for patients, specify units and urgency, and reach available voluntary donors.',
      ctaText: 'Create Blood Request',
      action: () => {
        if (!isLoggedIn) {
          navigate('/register');
        } else {
          navigate('/dashboard/requester');
        }
      },
      iconColor: 'text-[var(--color-warning)]',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z" />
          <path d="M12 9v6m-3-3h6" />
        </svg>
      ),
    },
    {
      id: 'become-donor',
      title: 'Become a Donor',
      highlight: false,
      badge: 'Save Lives',
      description: 'Register your blood group, maintain availability status, and receive alerts only when compatible local patients need assistance.',
      ctaText: 'Register as Donor',
      action: handleBecomeDonor,
      iconColor: 'text-[var(--color-primary)]',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
        </svg>
      ),
    },
    {
      id: 'donation-camps',
      title: 'Blood Donation Camps',
      highlight: false,
      badge: 'Community Drives',
      description: 'Discover upcoming community and voluntary donation camps near you organized by authorized centers.',
      ctaText: 'Discover Camps',
      action: handleBloodCamps,
      iconColor: 'text-[var(--color-info)]',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 21h18" />
          <path d="M19 21v-4" />
          <path d="M5 21v-4" />
          <path d="M12 3v18" />
          <path d="M12 8l7 4-7 4" />
        </svg>
      ),
    },
    {
      id: 'register-camp',
      title: 'Register a Donation Camp',
      highlight: false,
      badge: 'For Organizers',
      description: 'Authorized organizations, blood centers, or NGOs can submit donation camp details for community awareness.',
      ctaText: 'Submit Camp Info',
      action: handleCreateCamp,
      iconColor: 'text-[var(--color-info)]',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="12" y1="18" x2="12" y2="12" />
          <line x1="9" y1="15" x2="15" y2="15" />
        </svg>
      ),
    },
  ];

  return (
    <section id="services" className="py-[clamp(4rem,5vw+2rem,7rem)] bg-[var(--bg-canvas)]">
      <div className="max-w-content-fluid mx-auto">

        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-14">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-3">
            <span>Core Services</span>
          </div>
          <h2 className="text-[clamp(1.75rem,2.5vw+0.75rem,3.25rem)] font-extrabold text-[var(--text-primary)] tracking-tight mb-4">
            Everything you need, connected.
          </h2>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
            One unified platform connecting voluntary donors, patients in urgent need, verified blood centers, and organized donation drives.
          </p>
        </div>

        {/* 6 Clean Consistent Service Cards */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {services.map((service) => (
            <div
              key={service.id}
              className={`rounded-2xl p-6 sm:p-7 flex flex-col justify-between transition-all duration-200 ${
                service.highlight
                  ? 'bg-[var(--bg-surface)] border border-[var(--color-primary)]/30 hover:border-[var(--color-primary)]/50 shadow-[var(--card-shadow)]'
                  : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-medium)] hover:shadow-[var(--card-shadow-hover)]'
              }`}
            >
              <div>
                {/* Header row: icon + badge */}
                <div className="flex items-center justify-between mb-5">
                  <div className="w-12 h-12 rounded-lg bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] flex items-center justify-center">
                    <div className={service.iconColor}>
                      {service.icon}
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border ${
                      service.highlight
                        ? 'bg-[var(--color-primary-light)] text-[var(--color-primary)] border-[var(--color-primary)]/20'
                        : 'bg-[var(--bg-surface-secondary)] text-[var(--text-muted)] border-[var(--border-subtle)]'
                    }`}
                  >
                    {service.badge}
                  </span>
                </div>

                {/* Title */}
                <h3 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] mb-2.5">
                  {service.title}
                </h3>

                {/* Description */}
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed mb-6">
                  {service.description}
                </p>
              </div>

              {/* Action Button */}
              <div className="pt-4 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={service.action}
                  className={`w-full py-2.5 px-4 rounded-md text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] ${
                    service.highlight
                      ? 'bg-[var(--color-primary)] text-[var(--text-inverse)] hover:bg-[var(--color-primary-hover)]'
                      : 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-medium)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-secondary)]'
                  }`}
                >
                  <span>{service.ctaText}</span>
                  <span>→</span>
                </button>
              </div>
            </div>
          ))}
        </div>

      </div>
    </section>
  );
};
