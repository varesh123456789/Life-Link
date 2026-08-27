import { useNavigate } from 'react-router-dom';
import { useHomeNav } from './useHomeNav';

export const IndividualSection = () => {
  const { isLoggedIn, role, handleDashboard, handleBecomeDonor, handleFindBlood } = useHomeNav();
  const navigate = useNavigate();

  const isDonor = role === 'donor';
  const isRequester = role === 'requester';

  return (
    <section id="features" className="py-24 bg-[#0D1013] relative overflow-hidden border-y border-white/5">
      {/* Background glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-[#C8102E]/5 rounded-full blur-[150px] pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#14171A] border border-white/10 text-xs font-bold uppercase tracking-wider text-[#E21A3A] mb-4">
            <span>The Human Dimension</span>
          </div>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white tracking-tight homepage-heading mb-4">
            Give When You Can. Ask When You Need.
          </h2>
          <p className="text-base sm:text-lg text-[#C8CDD2] leading-relaxed">
            Healthcare is cyclical. Today you may be able to save a stranger’s life; tomorrow you or a loved one might need the same support.
          </p>
        </div>

        {/* Dual Path Interactive Cards */}
        <div className="grid md:grid-cols-2 gap-8 mb-12">
          
          {/* Path 1: I Want to Donate */}
          <div className="group bg-[#14171A] rounded-3xl p-8 lg:p-10 border border-white/10 hover:border-[#E21A3A]/40 transition-all duration-300 flex flex-col justify-between shadow-xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-[#E21A3A]/5 rounded-bl-full pointer-events-none group-hover:bg-[#E21A3A]/10 transition-colors" />

            <div>
              <div className="w-14 h-14 rounded-2xl bg-[#191D21] border border-white/10 flex items-center justify-center mb-6 text-2xl shadow-inner group-hover:scale-110 transition-transform">
                ❤️
              </div>

              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#E21A3A]">
                  Path A: Voluntary Donor
                </div>
                {isLoggedIn && isDonor && (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#22C55E] bg-[#22C55E]/10 px-2 py-0.5 rounded border border-[#22C55E]/20">
                    Your Active Role
                  </span>
                )}
                {isLoggedIn && isRequester && (
                  <span className="text-[10px] font-semibold text-[#7F878F] bg-white/5 px-2 py-0.5 rounded">
                    You're registered as Requester
                  </span>
                )}
              </div>

              <h3 className="text-2xl lg:text-3xl font-bold text-white homepage-heading mb-4">
                I Want to Donate
              </h3>
              <p className="text-[#C8CDD2] text-sm sm:text-base leading-relaxed mb-6">
                Register your blood group, set your availability status, and receive alerts only when compatible patients in your area face urgent medical needs.
              </p>

              {/* Feature Highlights */}
              <ul className="space-y-3 mb-8 text-sm text-[#C8CDD2]">
                <li className="flex items-start gap-3">
                  <span className="text-[#22C55E] mt-0.5 font-bold">✓</span>
                  <span>Set availability status & manage donation cool-down periods.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-[#22C55E] mt-0.5 font-bold">✓</span>
                  <span>Direct coordination with verified hospital collection teams.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-[#22C55E] mt-0.5 font-bold">✓</span>
                  <span>Track lifetime donation impact and reliability recognition.</span>
                </li>
              </ul>
            </div>

            <div>
              {isLoggedIn ? (
                isDonor ? (
                  <button
                    onClick={handleDashboard}
                    className="w-full py-3.5 px-6 rounded-xl text-sm font-bold bg-gradient-to-r from-[#C8102E] to-[#E21A3A] text-white hover:brightness-110 shadow-md transition-all flex items-center justify-center gap-2 group/btn"
                  >
                    <span>Go to My Dashboard</span>
                    <span className="group-hover/btn:translate-x-1 transition-transform">→</span>
                  </button>
                ) : (
                  <button
                    onClick={() => navigate('/register')}
                    className="w-full py-3.5 px-6 rounded-xl text-sm font-semibold bg-[#191D21] text-[#C8CDD2] hover:text-white hover:bg-[#20252A] border border-white/10 transition-all flex items-center justify-center gap-2 group/btn"
                  >
                    <span>Register a Donor Account</span>
                    <span className="group-hover/btn:translate-x-1 transition-transform">→</span>
                  </button>
                )
              ) : (
                <button
                  onClick={handleBecomeDonor}
                  className="w-full py-3.5 px-6 rounded-xl text-sm font-bold bg-[#191D21] text-white hover:bg-gradient-to-r hover:from-[#C8102E] hover:to-[#E21A3A] border border-white/10 hover:border-transparent transition-all shadow-md flex items-center justify-center gap-2 group/btn"
                >
                  <span>Register as a Donor</span>
                  <span className="group-hover/btn:translate-x-1 transition-transform">→</span>
                </button>
              )}
            </div>
          </div>

          {/* Path 2: I Need Blood */}
          <div className="group bg-[#14171A] rounded-3xl p-8 lg:p-10 border border-white/10 hover:border-[#E21A3A]/40 transition-all duration-300 flex flex-col justify-between shadow-xl relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-[#C8102E]/5 rounded-bl-full pointer-events-none group-hover:bg-[#C8102E]/10 transition-colors" />

            <div>
              <div className="w-14 h-14 rounded-2xl bg-[#191D21] border border-white/10 flex items-center justify-center mb-6 text-2xl shadow-inner group-hover:scale-110 transition-transform">
                🆘
              </div>

              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[#E21A3A]">
                  Path B: Patient / Requester
                </div>
                {isLoggedIn && isRequester && (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#22C55E] bg-[#22C55E]/10 px-2 py-0.5 rounded border border-[#22C55E]/20">
                    Your Active Role
                  </span>
                )}
                {isLoggedIn && isDonor && (
                  <span className="text-[10px] font-semibold text-[#7F878F] bg-white/5 px-2 py-0.5 rounded">
                    You're registered as Donor
                  </span>
                )}
              </div>

              <h3 className="text-2xl lg:text-3xl font-bold text-white homepage-heading mb-4">
                I Need Blood
              </h3>
              <p className="text-[#C8CDD2] text-sm sm:text-base leading-relaxed mb-6">
                Broadcast an emergency or scheduled requirement specifying blood group, hospital location, units required, and urgency tier to find matching donors.
              </p>

              {/* Feature Highlights */}
              <ul className="space-y-3 mb-8 text-sm text-[#C8CDD2]">
                <li className="flex items-start gap-3">
                  <span className="text-[#22C55E] mt-0.5 font-bold">✓</span>
                  <span>Instant matching with compatible donors across verified networks.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-[#22C55E] mt-0.5 font-bold">✓</span>
                  <span>Urgency prioritization (Critical, Urgent, Standard) for triage.</span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="text-[#22C55E] mt-0.5 font-bold">✓</span>
                  <span>Live status tracking from request creation to donor fulfillment.</span>
                </li>
              </ul>
            </div>

            <div>
              {isLoggedIn ? (
                isRequester ? (
                  <button
                    onClick={handleDashboard}
                    className="w-full py-3.5 px-6 rounded-xl text-sm font-bold bg-gradient-to-r from-[#C8102E] to-[#E21A3A] text-white hover:brightness-110 shadow-md transition-all flex items-center justify-center gap-2 group/btn"
                  >
                    <span>Go to My Dashboard</span>
                    <span className="group-hover/btn:translate-x-1 transition-transform">→</span>
                  </button>
                ) : (
                  <button
                    onClick={() => navigate('/register')}
                    className="w-full py-3.5 px-6 rounded-xl text-sm font-semibold bg-[#191D21] text-[#C8CDD2] hover:text-white hover:bg-[#20252A] border border-white/10 transition-all flex items-center justify-center gap-2 group/btn"
                  >
                    <span>Register a Requester Account</span>
                    <span className="group-hover/btn:translate-x-1 transition-transform">→</span>
                  </button>
                )
              ) : (
                <button
                  onClick={handleFindBlood}
                  className="w-full py-3.5 px-6 rounded-xl text-sm font-bold bg-[#191D21] text-white hover:bg-gradient-to-r hover:from-[#C8102E] hover:to-[#E21A3A] border border-white/10 hover:border-transparent transition-all shadow-md flex items-center justify-center gap-2 group/btn"
                >
                  <span>Create Blood Request</span>
                  <span className="group-hover/btn:translate-x-1 transition-transform">→</span>
                </button>
              )}
            </div>
          </div>

        </div>

        {/* Roadmap Transparency Box per §3.5 */}
        <div className="bg-[#191D21]/80 rounded-2xl border border-white/10 p-6 flex flex-col sm:flex-row items-center gap-5">
          <div className="w-12 h-12 rounded-xl bg-[#14171A] border border-white/10 flex items-center justify-center flex-shrink-0 text-xl">
            🧭
          </div>
          <div className="flex-1 text-center sm:text-left">
            <h4 className="text-sm font-bold text-white mb-1">
              The Future of LifeLink: Unified Individual Accounts
            </h4>
            <p className="text-xs sm:text-sm text-[#7F878F] leading-relaxed">
              Right now, accounts are dedicated by chosen role (<strong className="text-[#C8CDD2]">Donor</strong>, <strong className="text-[#C8CDD2]">Requester</strong>, or <strong className="text-[#C8CDD2]">Hospital Admin</strong>) upon registration. A single individual account that seamlessly toggles between giving and requesting blood is on our official product roadmap.
            </p>
          </div>
        </div>

      </div>
    </section>
  );
};
