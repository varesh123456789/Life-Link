import { Link } from 'react-router-dom';
import { useHomeNav } from './useHomeNav';

export const HomeFooter = () => {
  const { isLoggedIn, handleDashboard, handleSignOut } = useHomeNav();

  const scrollToAnchor = (e, id) => {
    e.preventDefault();
    const elem = document.querySelector(id);
    if (elem) {
      elem.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <footer className="bg-[#050607] text-[#C8CDD2] border-t border-white/10 pt-16 pb-12 relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 pb-12 border-b border-white/10">
          
          {/* Col 1 & 2: Brand & Mission */}
          <div className="lg:col-span-2 space-y-4">
            <Link to="/" className="flex items-center space-x-3 group inline-flex focus:outline-none">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#E21A3A] to-[#990B22] p-0.5 shadow-md shadow-[#C8102E]/30 flex items-center justify-center">
                <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5 text-white" stroke="currentColor" strokeWidth="2.2">
                  <path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z" fill="currentColor" fillOpacity="0.25" />
                  <path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z" />
                  <path d="M12 9v6m-3-3h6" stroke="white" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </div>
              <span className="text-xl font-bold tracking-tight text-white homepage-heading">
                Life<span className="text-[#E21A3A]">Link</span>
              </span>
            </Link>

            <p className="text-sm text-[#7F878F] max-w-sm leading-relaxed">
              Connecting blood. Connecting lives. A verified public healthcare coordination network for donors, patients, and medical centers.
            </p>

            <div className="text-xs text-[#7F878F]">
              <span className="text-[#22C55E]">●</span> Operating voluntary coordination across India.
            </div>
          </div>

          {/* Col 3: Navigation */}
          <div>
            <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-4">
              Explore Network
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <a
                  href="#features"
                  onClick={(e) => scrollToAnchor(e, '#features')}
                  className="text-[#7F878F] hover:text-white transition-colors"
                >
                  Features & Paths
                </a>
              </li>
              <li>
                <a
                  href="#how-it-works"
                  onClick={(e) => scrollToAnchor(e, '#how-it-works')}
                  className="text-[#7F878F] hover:text-white transition-colors"
                >
                  How It Works
                </a>
              </li>
              <li>
                <a
                  href="#network"
                  onClick={(e) => scrollToAnchor(e, '#network')}
                  className="text-[#7F878F] hover:text-white transition-colors"
                >
                  India Network
                </a>
              </li>
              <li>
                <a
                  href="#impact"
                  onClick={(e) => scrollToAnchor(e, '#impact')}
                  className="text-[#7F878F] hover:text-white transition-colors"
                >
                  Live Impact
                </a>
              </li>
            </ul>
          </div>

          {/* Col 4: Trust & Support */}
          <div>
            <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-4">
              Trust & Guidance
            </h4>
            <ul className="space-y-2.5 text-sm">
              <li>
                <a
                  href="#trust"
                  onClick={(e) => scrollToAnchor(e, '#trust')}
                  className="text-[#7F878F] hover:text-white transition-colors"
                >
                  Security & RLS
                </a>
              </li>
              <li>
                <a
                  href="#faq"
                  onClick={(e) => scrollToAnchor(e, '#faq')}
                  className="text-[#7F878F] hover:text-white transition-colors"
                >
                  Frequently Asked Questions
                </a>
              </li>
              <li>
                <Link to="/login" className="text-[#7F878F] hover:text-white transition-colors">
                  Hospital Partner Access
                </Link>
              </li>
            </ul>
          </div>

          {/* Col 5: Account Access */}
          <div>
            <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-4">
              Account Access
            </h4>
            <div className="flex flex-col space-y-2">
              {isLoggedIn ? (
                <>
                  <button
                    onClick={handleDashboard}
                    className="w-full py-2 px-3 text-center text-xs font-bold rounded-lg bg-[#C8102E] text-white hover:bg-[#E21A3A] transition-colors shadow-sm"
                  >
                    My Dashboard
                  </button>
                  <button
                    onClick={handleSignOut}
                    className="w-full py-2 px-3 text-center text-xs font-semibold rounded-lg bg-[#14171A] text-[#C8CDD2] hover:text-white border border-white/10 transition-colors"
                  >
                    Logout
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/register"
                    className="w-full py-2 px-3 text-center text-xs font-bold rounded-lg bg-[#C8102E] text-white hover:bg-[#E21A3A] transition-colors shadow-sm"
                  >
                    Register Now
                  </Link>
                  <Link
                    to="/login"
                    className="w-full py-2 px-3 text-center text-xs font-semibold rounded-lg bg-[#14171A] text-[#C8CDD2] hover:text-white border border-white/10 transition-colors"
                  >
                    Member Login
                  </Link>
                </>
              )}
            </div>
          </div>

        </div>

        {/* Footer Bottom Bar */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between text-xs text-[#7F878F] gap-4 text-center sm:text-left">
          <p>© 2026 LifeLink. Community Engineering Project (CEP). All rights reserved.</p>
          <p className="text-[11px] text-[#7F878F]">
            Strictly voluntary & non-commercial public health initiative.
          </p>
        </div>

      </div>
    </footer>
  );
};
