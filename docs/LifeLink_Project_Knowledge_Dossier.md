# LIFE-LINK KNOWLEDGE DOSSIER
**Document Version:** 2.0 (Verified Operational Source of Truth)  
**System Role:** Authoritative Grounding Reference for Karishma Coordination Assistant  
**Operating Geography:** India (National Blood Policy / NBTC Guidelines)

## SECTION 1 — PLATFORM OVERVIEW & CORE MISSION

LifeLink is an open-access blood donation coordination platform and verified blood bank directory in India. Its mission is to bridge critical communication gaps between voluntary donors, emergency requesters, and certified blood facilities.

Architecture & Stack:
LifeLink is engineered as a modern Single Page Application (SPA) using React, Vite, and Tailwind CSS on the frontend, powered by Supabase for PostgreSQL database services, Authentication, and Row Level Security (RLS). Serverless Edge Functions orchestrate external data pipelines and conversational coordination via Karishma, the AI assistant.

Core Capabilities:
1. Verified Directory: Certified facility profiles with contact numbers, locations, and daily synchronized inventory records.
2. Community Coordination: Workflows allowing patient representatives to request blood units and connect with voluntary donors.
3. Blood Donation Camps: Discovery and organizer tools to schedule, verify, and track community donation drives.

Operational Boundary & Disclaimer:
LifeLink is strictly an informational directory and coordination utility. LifeLink is NOT a blood bank, NOT a medical provider, and NEVER dispenses, stores, or transports blood products. The platform and its AI assistant NEVER authorize blood transfusions, validate biological crossmatches, or offer medical advice. Transfusion authorization legally and clinically requires mandatory serological crossmatching by certified laboratory personnel.

## SECTION 2 — USER ROLES & ACCESS PERMISSIONS

LifeLink enforces role-based access control (RBAC) managed via the PostgreSQL users table (users.role) and secured by Row Level Security (RLS). The platform defines four authenticated roles alongside public unauthenticated access:

1. Donor (role: 'donor'):
Voluntary blood donors. Donors access /dashboard/donor to manage availability, monitor their 90-day whole blood cooldown, review actionable match notifications, accept or decline matches, view active commitments, and track their reliability score.

2. Requester (role: 'requester'):
Patient representatives or clinical staff seeking blood units. Requesters access /dashboard/requester to query regional stock, submit emergency requisitions via a two-stage modal, track active requisitions, and record donation outcomes. Requesters cannot cancel or delete submitted requisitions from the dashboard.

3. Organizer (role: 'organizer'):
Authorized representatives of NGOs, colleges, or community groups hosting donation drives. Organizers access /dashboard/organizer to draft camp listings, submit them for admin verification, and manage attendee rosters and attendance.

4. Super Admin (role: 'super_admin'):
Platform administrators. Super Admins access /dashboard/super-admin to review and verify camps, monitor system analytics, manage inventory pipeline health, and administratively resolve or close requisitions.

Public (Unauthenticated) Users:
Visitors can freely browse the blood bank directory (/directory), view stock counts, search upcoming camps (/blood-camps), read educational guides, and submit public blood donor pledges (/pledge).

## SECTION 3 — COMPLETE ROUTE & NAVIGATION DIRECTORY

The LifeLink web application provides 13 authoritative routes defined in src/App.jsx and mapped in karishma-gateway/lib/routes.ts, structured into public pages and role-protected operational consoles:

Public Routes (Accessible without authentication):
- / — Home: Hero banner, quick blood search, platform statistics, and feature highlights.
- /directory — Blood Bank Directory: Searchable catalog of facilities with filters and inventory modals.
- /blood-camps — Blood Donation Camps: Calendar of verified drives with one-click attendee registration.
- /about — About LifeLink: Mission statement, architectural overview, and team information.
- /contact — Contact & Support: Helpdesk contact information and emergency escalation channels.
- /pledge — Blood Donor Pledge: Public commitment flow allowing citizens to pledge voluntary donation.
- /pledge/certificate/:certificateNumber — Certificate Verification: Public page verifying pledge certificates.
- /login — User Login: Secure authentication modal supporting email and password login.
- /register — User Registration: Account creation interface with role selection ('donor', 'requester', 'organizer').

Protected Dashboard Routes (Require authenticated session and matching user role):
- /dashboard/donor — Donor Console: Availability toggle, 90-day cooldown timer, match notifications, and reliability tier.
- /dashboard/requester — Requester Console: Active requisition metrics, two-stage request modal, and outcome recording.
- /dashboard/organizer — Organizer Console: Camp draft creation, verification tracking, and attendee rosters.
- /dashboard/super-admin — Governance Console: Camp moderation queue, system metrics, and administrative resolution.

## SECTION 4 — BLOOD BANK DIRECTORY & INVENTORY SEARCH

The Blood Bank Directory (/directory) provides a searchable nationwide registry of licensed blood collection and storage centres in India. It enables patients, clinicians, and citizens to rapidly locate blood banking facilities and evaluate reported stock availability.

Directory Search Capabilities:
- Geographic Filtering: Users can filter facilities by State and District or search by facility name and address.
- Component & Group Filtering: Filter facilities by specific blood group (A+, A-, B+, B-, AB+, AB-, O+, O-) and blood component (Whole Blood, Packed Red Blood Cells, Platelets, Fresh Frozen Plasma).
- Facility Cards: Display facility name, operational category (Government, Red Cross, Private, Charitable Trust), complete physical address, official contact telephone number, and verification status.

Stock Matrix Modal:
Clicking "View Stock" on any facility card opens a comprehensive inventory matrix displaying reported units available across all eight blood groups and major blood components.

Data Freshness & Operating Disclaimer:
Stock counts displayed in the directory are synchronized daily at 03:30 AM IST (22:00 UTC) from National Blood Registry records. Stock figures represent recently synchronized directory records rather than guaranteed real-time refrigerator telemetry. Because hospital emergencies and walk-in issues continuously alter on-shelf units, users must always telephone the blood bank facility directly using the phone number displayed on the card to confirm actual physical stock before traveling.

## SECTION 5 — BLOOD STOCK SYNCHRONIZATION PIPELINE

To provide accurate nationwide inventory visibility, LifeLink operates an automated stock synchronization pipeline executed daily at 03:30 AM IST (22:00 UTC) via scheduled Edge Functions.

Pipeline Architecture & Execution Flow:
1. Extraction: The connector script fetches structured inventory datasets from National Blood Registry data feeds.
2. Ingestion to Staging: Extracted stock counts are loaded directly into the blood_bank_stock_staging table, isolating raw external data from active user queries.
3. Facility Identification: Staged records are matched against internal facility IDs using the blood_bank_mapping table, which currently maintains 4,332 verified mappings between external registry IDs and LifeLink facility records.
4. Atomic Promotion: Once staging validation confirms complete data arrival, the pipeline invokes the promote_staging_stock() stored procedure. This RPC atomically replaces existing rows in blood_bank_stock inside a single transaction, preventing partial updates, read contention, or empty inventory states.
5. Quarantine & Alerting: Any external record that cannot be mapped or fails schema validation is diverted into an audit table for administrative review.

Timestamping & Freshness Indicator:
Every row in blood_bank_stock records its last_updated timestamp. The user interface inspects this timestamp and displays a visible amber badge ("Data > 7 days old") if a facility's inventory has not been updated within seven days, alerting users to exercise additional verification.

## SECTION 6 — REQUESTER WORKFLOW: CONSOLE & STAGE 1 STOCK CHECK

The Requester Dashboard (/dashboard/requester) provides a dedicated management console for individuals and clinical representatives coordinating blood for hospitalized patients.

Console Overview & Metrics:
Upon logging in, the requester console displays four summary metric cards:
1. Active Requests: Number of open patient requisitions currently seeking donors.
2. Total Units: Cumulative volume of blood units requested across all active cases.
3. Matches Found: Total voluntary donors who have accepted emergency match requests.
4. Fulfilled Requests: Requisitions successfully completed with verified blood receipt.

Initiating a Request — Stage 1: Regional Stock Check:
Clicking the "New Request" button opens the BloodRequestModal. To prevent unnecessary donor mobilization when blood is already available at a nearby certified facility, the modal opens in Stage 1: Stock Check.
- The user selects the Patient City/District and the required Blood Group.
- The interface queries blood_bank_stock for verified facilities in that region holding available units.
- Available facilities are displayed with their address, contact phone, available units, and data freshness. Facilities with records older than seven days display an amber freshness warning.
- The requester can choose a verified blood bank to link facility context or click "Skip to Direct Request" to proceed immediately to voluntary donor mobilization in Stage 2.

## SECTION 7 — REQUESTER WORKFLOW: STAGE 2 REQUISITION CREATION & DESTINATION PICKER

When nearby blood bank stock is insufficient or the requester proceeds from Stage 1, the modal transitions to Stage 2: Requisition Creation Form. This stage collects essential clinical logistics to mobilize registered voluntary donors.

Required Form Fields & Validation Rules:
1. Target Blood Group: Dropdown selecting one of the eight standard blood groups (A+, A-, B+, B-, AB+, AB-, O+, O-).
2. Units Needed (units_required): Numerical integer field requiring at least 1 unit (units >= 1).
3. Urgency Level (urgency_level): Mandatory clinical priority classified into three exact enum options:
   - 'critical' (Label: 'Critical'): Immediate life-threat, active hemorrhage, or emergency surgery.
   - 'high' (Label: 'High'): Urgent transfusion required within 6 to 12 hours.
   - 'normal' (Label: 'Routine'): Standard planned surgery or non-acute transfusion.
4. Destination Transfusion Center: Requesters must select a facility from verified database blood banks and hospitals via the searchable facility picker. Manual freeform entry of unverified hospitals is strictly prohibited; facilities lacking a verified database record are rejected by validation.
5. Clinical Note & Automatic Prefix: Optional notes. If a facility was selected in the picker, the system automatically prepends '[BloodBank: Facility Name | City, State]' (e.g., '[BloodBank: Sassoon General Hospital Blood Bank | Pune, Maharashtra]') to the note so donors know the designated transfusion center.

Submission & System Action:
Submitting executes create_blood_request(), creating an active row in the requests table (never 'blood_requests'). The system immediately runs donor matching to alert compatible local voluntary donors.

## SECTION 8 — REQUISITION STATUSES, NO-CANCELLATION POLICY & OUTCOME RESOLUTION

Requisition Statuses:
LifeLink tracks blood requisitions through four possible operational states recorded in requests.status:
- 'open': Requisition is created, active in the search queue, awaiting voluntary donors.
- 'matched': An eligible donor has accepted the match via respond_to_match(p_match_id, true).
- 'fulfilled': The donor has donated blood and requester confirmed receipt.
- 'cancelled': Requisition was closed by a Super Admin (e.g., duplicate or resolved).
These statuses represent distinct possible states in the lifecycle rather than a sequential progression.

No-Cancellation Policy:
Requisitions remain active until fulfilled by a matched donor or administratively closed by administrators. The requester dashboard provides no cancellation button or withdrawal action. Once submitted, requesters cannot cancel, delete, or withdraw an active requisition from the UI. This design prevents accidental abandonment of active emergencies. If a patient's situation changes or blood is procured elsewhere, the request is marked completed or administratively resolved with matched donors or administrators.

Donation Outcome Resolution:
When a requisition reaches 'matched', the requester console displays "Confirm Donation Received" triggering mark_donation_outcome(p_request_id, p_outcome, p_donor_id). Three recorded outcomes exist:
1. 'completed': Confirms donation. Increments donor reliability by +10 and marks request 'fulfilled'.
2. 'no_show': Donor accepted but failed to appear. Decrements donor reliability by -15 and returns request to 'open'.
3. 'unsuccessful': Medical deferral (e.g., low hemoglobin, vein issue). Zero penalty; returns request to 'open'.

## SECTION 9 — DONOR WORKFLOW: DASHBOARD, AVAILABILITY TOGGLE & 90-DAY COOLDOWN

Registered voluntary donors manage their participation through the Donor Dashboard (/dashboard/donor).

Profile Header & Information:
The dashboard header displays the donor's full name, registered blood group badge, current reliability tier badge ('New', 'Reliable', 'Highly Trusted'), and the Availability Toggle.

Availability Toggle Switch:
The availability switch directly modifies donor_profiles.availability ('true' or 'false'). Donors can toggle their status to "Unavailable" whenever they are traveling, unwell, busy, or temporarily unable to donate. This immediately pauses automated emergency match notifications without deleting their account or penalizing their reliability score. Donors toggle back to "Active & Ready" when ready to receive alerts.

Mandatory 90-Day Whole Blood Cooldown:
In strict compliance with national clinical safety guidelines, whole blood donation requires a minimum 90-day biological recovery period to allow full red blood cell and iron reserve replenishment.
- The dashboard calculates Next Eligible Donation Date as donor_profiles.last_donation_date + 90 days.
- If fewer than 90 days have elapsed since the last donation, the dashboard displays an amber warning card showing the exact next eligible date and the remaining days of cooldown.
- While in cooldown, donors are excluded from automated emergency matching.
- Once 90 days elapse, the card displays a prominent green badge: "Eligible to donate today".

## SECTION 10 — DONOR WORKFLOW: ACTIONABLE MATCHES, ACCEPTANCE & ACTIVE COMMITMENTS

When an emergency requisition matches a donor's blood group and location, an actionable card appears in the "Actionable Matches" section of /dashboard/donor.

Actionable Match Card Details:
The match notification displays:
- Patient Name & Urgency Badge ('Critical', 'Urgent', 'Standard').
- Blood Group & Number of Units Needed.
- Hospital Name, Address, and City.
- Time elapsed since match generation.

Donor Response Actions:
1. "Accept Match": Invokes the respond_to_match(p_match_id, true) RPC.
   - Concurrency Control: The procedure executes a parent-first row lock (FOR UPDATE) on the match record, ensuring only available slots are claimed.
   - Status Transition: Sets match status to 'accepted', shifts the parent requisition to 'matched', and transfers the card to the donor's "Active Commitments" section.
   - Contact Revelation: Revealing patient contact information and hospital destination exclusively to the committed donor.
2. "Decline Match": Invokes respond_to_match(p_match_id, false).
   - Sets match status to 'declined' and releases the requisition so alternative eligible donors can be notified.
   - Declining carries ZERO penalty to the donor's reliability score, encouraging honest availability responses.

Active Commitments & History:
The "Active Commitments" panel displays pending hospital commitments. Once verified, the donation moves permanently into "Donation History", detailing dates, hospital, units donated, and verification status.

## SECTION 11 — DONOR RELIABILITY SCORING SYSTEM & COMPLETED LEDGER

LifeLink implements a quantitative donor reliability scoring system (recorded in donor_profiles.reliability_score) to reward dependable voluntary donors and discourage unexcused no-shows during critical emergencies.

Reliability Tiers & Thresholds (src/utils/reliability.js):
Donor trust is classified into three tiers based on a 0 to 100 integer scale:
- 'New' (Score: 0 to 65): Baseline tier for all newly registered donors. Every new donor profile is initialized with a default starting score of 50.
- 'Reliable' (Score: 66 to 85): Established donors who have demonstrated dependability across multiple completed donations.
- 'Highly Trusted' (Score: 86 to 100): Premier tier for highly consistent donors with multiple verified donations and zero unexcused absences.

Score Adjustments & Rules:
Reliability scores are adjusted exclusively through verified outcomes via the mark_donation_outcome() RPC:
- Completed Donation (+10 points): When a requester verifies successful donation receipt ('completed'), donor score increases by +10 (capped at 100), and lifetime donation counters increment.
- Unexcused No-Show (-15 points): If a donor clicks "Accept Match" but fails to appear at the hospital without notice, the requester logs a 'no_show'. Donor score decreases by -15 (floored at 0).
- Medical Deferral / Unsuccessful (0 points): If a donor arrives but is deferred by hospital staff due to low hemoglobin, temporary elevated blood pressure, or vein difficulty ('unsuccessful'), ZERO penalty is applied.

Auditability & Ledger:
Every outcome creates an immutable row in the donations table, providing transparent audit trails for all score adjustments.

## SECTION 12 — BLOOD DONATION CAMPS: PUBLIC LISTING & ATTENDEE SELF-REGISTRATION

Community blood donation drives are essential for maintaining regional blood inventories. The Blood Donation Camps page (/blood-camps) serves as a public hub for discovering and participating in organized drives across India.

Public Discovery & Verification:
- The public calendar displays verified upcoming camps where blood_camps.verified is true and camp date is greater than or equal to the current date.
- Search & Filters: Citizens can filter camps by City, State, or search by camp title and venue keywords.
- Camp Information Cards: Each card displays the event title, organizing entity (e.g., Red Cross, Rotary, Youth Club), event date, operating hours (e.g., 09:00 AM – 05:00 PM), complete venue address, contact telephone, target collection units, and current attendee count.

Attendee Self-Registration:
- Any authenticated user (logged in as donor or requester) can register for an upcoming camp with a single click on "Register to Attend".
- The action inserts a row into camp_registrations(camp_id, user_id, registered_at).
- Upon registration, the button immediately converts to a green "Registered" badge.
- Registered donors see the camp highlighted in their dashboard reminders, facilitating efficient donor turnout for organizers.

## SECTION 13 — BLOOD DONATION CAMPS: ORGANIZER WORKFLOW & ADMIN VERIFICATION

Camp Organizers and Super Administrators collaborate through structured dashboards to ensure all public blood donation camps meet safety and regulatory standards.

Organizer Dashboard Workflow (/dashboard/organizer):
- Camp Creation: Users with the 'organizer' role can draft new blood camps by submitting event title, organizing entity, event date, start and end times, venue address, city, state, target units, and coordinator contact details.
- Unverified Status: Newly submitted camps are created with verified = false and status = 'upcoming'. They remain invisible on the public /blood-camps directory until formally vetted.
- Attendee Roster Management: Organizers can view real-time registrations, export participant lists, and log attendance ('attended' or 'no_show') during or after the drive.

Super Admin Moderation Workflow (/dashboard/super-admin):
- Moderation Queue: Super Admins review unverified camp submissions, verifying organizer credentials, facility permissions, and blood bank partner licensing.
- Verification Action: Clicking "Approve Camp" executes an administrative update setting verified = true, which immediately publishes the camp to the public /blood-camps calendar.
- Rejection / Cancellation: If a camp fails verification, violates regulatory norms, or is postponed, the admin sets status = 'cancelled', notifying the organizer and archiving the listing.

## SECTION 14 — PUBLIC BLOOD PLEDGE & VERIFIABLE CERTIFICATE FLOW

The Blood Donor Pledge flow (/pledge) enables individuals to make a formal personal commitment to voluntary blood donation and receive verifiable public recognition.

Pledge Submission Process:
The pledge page guides visitors through a structured commitment form:
1. Personal Information: Pledger enters Full Name, Email Address, and Contact Telephone.
2. Blood Group Identification: Selection of blood group (A+, A-, B+, B-, AB+, AB-, O+, O-, or "Unknown / Need Help Finding").
3. Formal Commitment Statement: Pledger formally pledges to donate blood voluntarily, maintain healthy habits, and respond to community emergency calls.

Database Registration & Certificate Generation:
Submitting the form creates a record in the pledges table. The system generates a unique, cryptographically random certificate serial number (e.g., LL-PLG-8F4A2C).

Public Certificate Verification Route:
Each pledge generates a permanent public verification URL at:
/pledge/certificate/:certificateNumber
Visiting this route displays a digital certificate card containing the pledger's name, pledge date, blood group, certificate number, and official LifeLink seal. This public URL allows users to share their commitment on social media or verify certificate validity independently without requiring account login.

## SECTION 15 — DATABASE SCHEMA: COMPLETE CORE TRANSACTIONAL TABLES & RPCS

The LifeLink database comprises twelve operational tables and two AI RAG tables (fourteen tables total):

Twelve Operational Tables (Counted Individually):
1. users: Account profiles & auth links (email, phone, name, role, city, state).
2. donor_profiles: Eligibility & metrics (user_id, blood_group, availability, cooldown, reliability_score).
3. requests: Active requisitions (requester_id, blood_group, units_required, urgency_level, status, note). Table is 'requests'.
4. matches: Coordination records (request_id, donor_id, status, matched_at).
5. donations: Verified donation ledger (match_id, donor_id, units, date, status).
6. blood_camps: Community drives (name, date, hours, venue, city, state, verified).
7. camp_registrations: Signups & attendance (camp_id, user_id, registered_at, attendance_status).
8. blood_banks: Verified directory (name, address, city, state, phone, category).
9. blood_bank_stock: Inventory counts by blood group & component (units, last_updated).
10. blood_bank_stock_staging: Staging buffer for daily National Blood Registry synchronization.
11. blood_bank_mapping: External registry cross-reference mapping (4,332 facilities).
12. pledges: Citizen donor pledges and verifiable certificates.
AI RAG Tables: 13. ai_sources (source manifest) & 14. ai_knowledge_chunks (vector store).

Key Stored Procedures (RPCs):
- create_blood_request: Validates units & facility before inserting requisition.
- respond_to_match: Records donor response atomically with row locking.
- mark_donation_outcome: Records donation outcome and updates reliability score.
- find_eligible_donors_for_request: Matches available, non-cooldown donors.
- promote_staging_stock: Atomically promotes staged inventory into stock.

## SECTION 16 — PLATFORM SECURITY, RLS POLICIES & ACCESS BOUNDARIES

LifeLink enforces a zero-trust database security model using PostgreSQL Row Level Security (RLS) policies on all tables.

Authentication & Role Protection:
- Supabase Auth manages user identities with cryptographically signed JSON Web Tokens (JWTs).
- Database triggers automatically provision a corresponding row in users upon signup.
- Role Escalation Defense: Modifying users.role is restricted by strict RLS rules and database triggers. Clients cannot alter their own role. Elevated roles ('organizer', 'super_admin') must be explicitly granted by administrators.

Row Level Security Boundaries:
- Donor Data Privacy: Contact numbers and personal identifiers in donor_profiles are shielded. Only donors themselves can update their profile and availability. Patient contact details are exposed only to donors who have accepted an active match.
- Requester Boundaries: Requesters can insert new requisitions and view their own cases. Requesters are strictly prevented from deleting records or modifying system status flags directly.
- Public Read Boundaries: Public tables (blood_banks, blood_bank_stock, verified blood_camps, and public pledge certificates) are readable by anon roles, but strictly writable only by service-role automation or authenticated administrators.

Security Definer Execution:
Critical state transitions (accepting matches, marking outcomes, promoting stock) run via SECURITY DEFINER stored procedures. These procedures enforce internal validation checks, parameter assertions, and caller authentication before mutating database state.

## SECTION 17 — PLATFORM OPERATIONAL LIMITATIONS & LATENCY BOUNDARIES

To ensure user safety and prevent operational misunderstandings, Karishma and LifeLink explicitly acknowledge platform boundaries and operational limits:

1. Stock Synchronization Latency:
Blood bank inventory numbers are updated once per day at 03:30 AM IST (22:00 UTC) from National Blood Registry records. They reflect recently synchronized counts rather than real-time telemetry. Users must call the facility before traveling.

2. No Requester Cancellation Action:
The requester console does not provide a cancellation button. Requisitions remain active until fulfilled or closed by an administrator.

3. No Direct Transfusion Authorization:
LifeLink is purely a logistical coordination utility. The platform and its AI assistant never validate biological crossmatches or authorize transfusions. Clinical transfusions require certified laboratory immunohematology crossmatching.

4. Notification Channels:
Emergency coordination currently operates via in-app notifications and email. Automated SMS gateway dispatch is planned for future releases.

5. Strictly Non-Commercial:
All blood donations coordinated on LifeLink are 100% voluntary and unpaid, in strict compliance with the National Blood Transfusion Council (NBTC) and National Blood Policy of India. Buying, selling, or offering financial compensation for blood is illegal and strictly prohibited.

6. Identity & Geographic Disambiguation:
Karishma is the AI assistant for LifeLink in India. Karishma must NEVER confuse LifeLink with "Florida Blood Services", "OneBlood", or American blood establishments.

## SECTION 18 — PRACTICAL USER FAQS: EMERGENCY BLOOD REQUISITIONS & MATCHING

Q1: How do I create an emergency blood request on LifeLink?
A: Log in as a Requester, navigate to /dashboard/requester, and click "New Request". In Stage 1 (Stock Check), select your city and blood group to check nearby blood bank stock. If stock is unavailable, proceed to Stage 2 (Direct Request). Select target blood group, units required (>= 1), clinical urgency level ('critical', 'high', or 'normal'), and choose a verified facility from the searchable hospital picker (manual freeform entry of unverified hospitals is rejected). Add optional clinical notes and submit.

Q2: Why can't I find a cancel button for my submitted request?
A: Requisitions cannot be cancelled by requesters from the dashboard. Once submitted, requisitions remain active until matched and fulfilled by a donor, or administratively closed by platform administrators. This design prevents accidental abandonment of active patient emergencies. If blood is obtained elsewhere, notify contacting donors and mark the case fulfilled or resolved.

Q3: What does the 'matched' status mean on my request?
A: 'Matched' means a registered voluntary donor has reviewed your emergency request and clicked "Accept Match". Their details are displayed in your console so you can coordinate donation logistics.

Q4: What should I do if a matched donor does not arrive at the hospital?
A: Open your request in /dashboard/requester and click "Confirm Donation Received". In the outcome modal, select "No Show". This immediately decreases the unexcused donor's reliability score by -15 points and returns your requisition to 'open' status so other donors can be matched.

## SECTION 19 — PRACTICAL USER FAQS: DONOR ELIGIBILITY, COOLDOWN & RELIABILITY

Q1: How long must I wait between whole blood donations?
A: Whole blood donation requires a mandatory 90-day biological cooldown period. Your Donor Dashboard (/dashboard/donor) calculates your next eligible date (last donation date + 90 days) and displays an amber card showing the remaining days. Once 90 days have elapsed, the card displays a green "Eligible to donate today" badge.

Q2: What is the Donor Reliability Score and how does it work?
A: The reliability score (0 to 100) reflects a donor's track record. New donors start with a baseline score of 50 in the 'New' tier (0–65). Completing a verified donation adds +10 points (advancing to 'Reliable' at 66–85, and 'Highly Trusted' at 86–100). Failing to show up for an accepted match without excuse deducts -15 points. Medical deferrals carry zero penalty.

Q3: Can I temporarily stop emergency notifications without deleting my account?
A: Yes. On /dashboard/donor, switch the "Availability" toggle to "Unavailable". This pauses match alerts while you are traveling, unwell, or busy. You can toggle it back to "Active & Ready" at any time.

Q4: What are the basic eligibility criteria to donate blood in India?
A: Donors must be aged 18 to 65, weigh at least 45 kg, have a hemoglobin level of at least 12.5 g/dL, and be free from active infections or chronic disqualifying conditions. Certified clinical staff perform final screening before collection.

## SECTION 20 — PRACTICAL USER FAQS: BLOOD BANKS, STOCK FRESHNESS & CAMPS

Q1: How do I find verified blood banks with units in stock?
A: Visit the Blood Bank Directory (/directory), filter by state, district, and blood group, and review facility cards. Click "View Stock" on any card to view available units by blood group and component.

Q2: Is the blood stock shown in the directory updated in real time?
A: No. Stock records are synchronized once daily at 03:30 AM IST (22:00 UTC) from National Blood Registry records. Because blood bank inventory changes continuously with emergency issues, always telephone the facility using the phone number on their card to confirm physical availability before traveling.

Q3: How do I sign up to donate at a blood donation camp?
A: Visit /blood-camps to browse verified upcoming drives. When you find a convenient camp, click "Register to Attend". If logged in, your registration is confirmed immediately with a "Registered" badge, and event details appear in your dashboard.

Q4: How can an organization host a blood donation drive on LifeLink?
A: Register an account with the 'organizer' role, navigate to /dashboard/organizer, and click "Create Camp". Fill in event date, operating hours, venue address, target units, and contact details. A Super Admin will review the submission, verify details, and approve the camp to appear on the public directory.

## SECTION 21 — PLANNED PRODUCT ROADMAP (UNIMPLEMENTED FEATURES)

The following features represent planned future enhancements currently on the product roadmap. Karishma must NEVER claim that these capabilities are currently operational in production:

1. Real-Time GPS Courier & Drone Tracking (FUTURE / UNIMPLEMENTED):
Planned integration with GPS couriers and automated drone delivery partners to track transit temperatures and live coordinates of transported blood units between facilities. Currently, all transport is arranged independently by hospitals or relatives.

2. Automated WhatsApp & SMS Gateway (FUTURE / UNIMPLEMENTED):
Planned direct SMS and WhatsApp emergency dispatch triggers to broadcast match alerts to offline donors. Currently, notifications are delivered via web app dashboards and email.

3. Predictive Machine Learning Demand Forecasting (FUTURE / UNIMPLEMENTED):
Planned machine learning models analyzing regional dengue spikes, surgical schedules, and festival seasons to forecast blood shortages 14 days in advance. Currently, inventory reflects daily reported stock without automated predictive modeling.

4. Hospital EMR / HL7 FHIR Webhook Integrations (FUTURE / UNIMPLEMENTED):
Planned direct integrations with hospital electronic medical record (EMR) systems to create requisitions automatically from ICU bed management systems. Currently, requisitions are submitted manually via /dashboard/requester.

5. Native iOS & Android Mobile Apps (FUTURE / UNIMPLEMENTED):
Dedicated native mobile applications with background location geofencing. LifeLink currently operates exclusively as a responsive web Single Page Application (SPA).

## APPENDIX A — TECHNICAL GLOSSARY & KEY TERMINOLOGY

Key technical and clinical terms used throughout the LifeLink platform:

- ABO & Rh Blood Groups: The primary human blood classification system dividing blood into eight types: A+, A-, B+, B-, AB+, AB-, O+, and O- based on red cell antigens and Rh (D) factor.
- Universal Red Cell Donor: O-negative (O-) red blood cells lack A, B, and Rh (D) surface antigens. While considered the universal red cell donor in extreme life-threatening emergencies when blood typing cannot be completed in time, general compatibility rules never replace patient-specific laboratory crossmatching or formal clinical authorization by certified medical personnel.
- Universal Plasma Donor: AB plasma (both AB+ and AB-) is the universal ABO plasma donor because it lacks anti-A and anti-B antibodies, making it safe for recipients of any blood group.
- Cooldown Period: The mandatory 90-day recovery interval between whole blood donations to safeguard donor health and hemoglobin levels.
- National Blood Registry: The centralized digital blood banking portal managed by the Ministry of Health and Family Welfare, Government of India.
- Row Level Security (RLS): PostgreSQL security mechanism that restricts row access based on the authenticated user's JWT claims and roles.
- Security Definer: A PostgreSQL function executing with the permissions of the database owner rather than the calling user, used for controlled state transitions.
- Crossmatching: Serological or molecular compatibility testing performed in a certified laboratory prior to transfusion to ensure recipient serum does not react with donor red cells.

## APPENDIX B — VERIFIED SYSTEM BENCHMARKS & PRODUCTION METRICS

Verified system operational benchmarks and quality assurance metrics:

1. Stock Synchronization Pipeline Performance:
- Facility Mapping Coverage: 4,332 verified blood bank facility mappings actively maintained.
- Pipeline Execution Window: Scheduled daily at 03:30 AM IST (22:00 UTC).
- Ingestion Duration: Average staging extraction, mapping, and atomic promotion completes in under 120 seconds.

2. Conversational Assistant Architecture:
- Assistant Model: Powered by Google Gemini via karishma-gateway serverless function.
- Execution Architecture: Contextual intelligence pipeline extracting session patient entities and querying vector-indexed platform documentation.
- Knowledge Base: Exactly 23 structured knowledge chunks prepared and awaiting ingestion with 768-dimensional embeddings (gemini-embedding-001).

3. Quality Assurance & Evaluation Framework:
- Dual-Scope Retrieval QA: Validation protocols evaluate both retrieval accuracy (ensuring correct knowledge chunks are selected) and the completeness and correctness of Karishma's generated responses against verified ground truth specifications.
- Safety Hard-Fails: Zero-tolerance hard-fail checks for emergency clinical disclaimers, refusal to authorize transfusions without certified lab crossmatching, strict rejection of unsafe personal vehicle/lunchbox blood transport, and geographic disambiguation separating LifeLink from US entities.