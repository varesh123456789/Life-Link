// Phase 1 — Life-Link Verified Route Registry & Navigation Knowledge
// Source of truth: src/App.jsx routes and ProtectedRoute components.

export interface RouteDefinition {
  path: string;
  name: string;
  access: "public" | "protected";
  requiredRole?: "donor" | "requester" | "organizer" | "super_admin" | "authenticated";
  description: string;
  userActions: string[];
}

export const SITE_ROUTES: RouteDefinition[] = [
  {
    path: "/",
    name: "Homepage",
    access: "public",
    description: "Life-Link homepage with platform overview, core service tabs, emergency guidelines, and quick entry points.",
    userActions: ["view homepage", "explore services", "learn about blood donation", "get started"],
  },
  {
    path: "/directory",
    name: "Blood Bank Directory",
    access: "public",
    description: "Public directory of verified blood banks across India with state, city, and pincode search and stock availability views.",
    userActions: ["find blood banks", "search blood bank directory", "check blood availability", "find blood banks near me", "search blood banks by city or pincode"],
  },
  {
    path: "/blood-camps",
    name: "Blood Donation Camps",
    access: "public",
    description: "Browse upcoming and active voluntary blood donation camps, view dates, venues, organizers, and register for camps.",
    userActions: ["find blood donation camps", "view upcoming camps", "register for a donation camp", "find blood drive"],
  },
  {
    path: "/pledge",
    name: "Blood Donation Pledge",
    access: "public",
    description: "Public blood donation pledge where individuals commit to voluntary donation and generate an instant certificate.",
    userActions: ["make a pledge", "pledge to donate blood", "sign blood donation pledge"],
  },
  {
    path: "/pledge/certificate/:certificateNumber",
    name: "Pledge Certificate",
    access: "public",
    description: "View, download, or verify a specific blood donation pledge certificate using its unique certificate number.",
    userActions: ["view pledge certificate", "verify pledge certificate", "see my certificate", "check certificate"],
  },
  {
    path: "/login",
    name: "User Login",
    access: "public",
    description: "Sign in to Life-Link for registered donors, requesters, camp organizers, and administrators.",
    userActions: ["log in", "sign in", "access my account"],
  },
  {
    path: "/register",
    name: "User Registration",
    access: "public",
    description: "Create a new Life-Link account as a voluntary donor, requester, or organizer.",
    userActions: ["register", "sign up", "create an account", "join as a donor"],
  },
  {
    path: "/dashboard/donor",
    name: "Donor Dashboard",
    access: "protected",
    requiredRole: "donor",
    description: "Private dashboard for registered donors to view donation history, update availability, track cooldown, and review donation requests.",
    userActions: ["see donation history", "view donor profile", "donor dashboard", "update donor availability", "view donation requests"],
  },
  {
    path: "/dashboard/requester",
    name: "Requester Dashboard",
    access: "protected",
    requiredRole: "requester",
    description: "Private dashboard for patients and relatives to create new blood requisitions, track request fulfillment, and view matched standby donors.",
    userActions: ["request blood", "create a blood request", "track blood request", "requester dashboard", "see matched donors"],
  },
  {
    path: "/dashboard/organizer",
    name: "Organizer Dashboard",
    access: "protected",
    requiredRole: "organizer",
    description: "Private dashboard for camp organizers to create, manage, and monitor blood donation camps and track attendee registrations.",
    userActions: ["manage donation camps", "organize a camp", "organizer dashboard", "track camp registrations"],
  },
  {
    path: "/dashboard/super-admin",
    name: "Super-Admin Dashboard",
    access: "protected",
    requiredRole: "super_admin",
    description: "Administrative dashboard for platform management, verifying submitted blood camps, reviewing user metrics, and system auditing.",
    userActions: ["verify camps", "super admin dashboard", "admin controls", "manage system"],
  },
  {
    path: "/privacy",
    name: "Privacy Policy",
    access: "public",
    description: "Official Life-Link privacy policy covering data handling, donor confidentiality, and security protections.",
    userActions: ["view privacy policy", "privacy practices", "how is my data protected"],
  },
  {
    path: "/terms",
    name: "Terms and Conditions",
    access: "public",
    description: "Official terms of service, platform rules, non-commercial blood donation policies, and legal disclaimers.",
    userActions: ["view terms and conditions", "terms of service", "platform rules"],
  },
];

/**
 * Generates route-aware grounding text for Karishma's system prompt.
 * Ensures Karishma answers navigation questions with exact routes and
 * distinguishes public from authenticated/protected routes.
 */
export function getRouteKnowledgePrompt(): string {
  const publicRoutes = SITE_ROUTES.filter((r) => r.access === "public");
  const protectedRoutes = SITE_ROUTES.filter((r) => r.access === "protected");

  const pubList = publicRoutes
    .map((r) => `- **${r.name}** (\`${r.path}\`): ${r.description}`)
    .join("\n");

  const protList = protectedRoutes
    .map(
      (r) =>
        `- **${r.name}** (\`${r.path}\`): ${r.description} *(Requires authentication; login as ${r.requiredRole || "authorized user"})*`
    )
    .join("\n");

  return `VERIFIED LIFE-LINK ROUTE & NAVIGATION DIRECTORY (from App.jsx):
The following is the authoritative list of active routes on the Life-Link platform:

PUBLIC ROUTES (No login required):
${pubList}

PROTECTED ROUTES (Authentication / login required):
${protList}

STRICT NAVIGATION INSTRUCTIONS:
1. When linking to a Life-Link page or feature, ALWAYS format it as a clickable Markdown link with a clear, human-readable page name (e.g., [Blood Bank Directory](/directory), [Blood Donation Camps](/blood-camps), [Requester Dashboard](/dashboard/requester)). Never display raw slash paths such as \`/blood-camps\` or \`/register\` as visible prose or code text.
2. Clearly distinguish between Public and Protected routes:
   - For public features ([Blood Bank Directory](/directory), [Blood Donation Camps](/blood-camps), [Blood Donation Pledge](/pledge), [Privacy Policy](/privacy), [Terms and Conditions](/terms)), indicate they are directly accessible.
   - For protected dashboards ([Donor Dashboard](/dashboard/donor), [Requester Dashboard](/dashboard/requester), [Organizer Dashboard](/dashboard/organizer), [Super-Admin Dashboard](/dashboard/super-admin)), ALWAYS mention that logging in with the appropriate role account is required.
3. Be concise and direct in navigation responses. Example: "You can browse verified facilities in the [Blood Bank Directory](/directory)."
4. Never invent routes that are not listed in this directory.`;
}
