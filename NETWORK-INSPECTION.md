# LifeLink — Network Section Inspection & Handoff

## Purpose
This file preserves the current LifeLink homepage Network/Blood Network context for a new Antigravity session.

**Current task: Network section only.**

Do NOT modify Login, Register, dashboards, authentication, roles, protected routes, or unrelated homepage sections.

## Current Project
Technology:
- React
- Vite
- Supabase
- React Router
- Existing Tailwind/CSS setup

Relevant files inspected:
- `src/pages/HomePage.jsx`
- `src/components/homepage/NetworkSection.jsx`
- `src/components/homepage/HospitalNetwork.jsx`
- `src/components/homepage/homepage.css`
- `src/index.css`
- `tailwind.config.js`
- `src/utils/cities.js`
- `src/lib/supabaseClient.js`

The current Network section contains hardcoded/demo blood-bank hub data. It must be replaced by the provided real blood-bank dataset.

## Dataset
A blood-bank CSV dataset has been provided separately, expected to contain approximately 2,823 records.

Expected fields include:
- Sr No
- Blood Bank Name
- State
- District
- City
- Address
- Pincode
- Contact No
- Mobile
- Helpline
- Email
- Website
- Nodal Officer
- Category
- Blood Component Available
- Apheresis
- Service Time
- License #
- Date License Obtained
- Date of Renewal
- Latitude
- Longitude

Use the exact CSV schema after inspecting the file.

## Data Rules
The CSV is a **blood-bank directory**, not guaranteed real-time inventory.

Never interpret `Blood Component Available` as live blood-unit inventory.

Do not fabricate:
- blood units
- availability
- donations
- requests fulfilled
- lives saved
- timestamps

Use the CSV as the source of truth for directory/location information.

## Existing Demo Data
Remove the existing demo/24-bank data completely. Do not mix it with the CSV and do not leave old demo markers/statistics.

## Network Goal
Create an original premium LifeLink network experience centered around:

**INDIA, CONNECTED BY BLOOD.**

e-RaktKosh is inspiration ONLY for the interaction model:

India map → click state → selected state → statistics update → network filters.

Do NOT copy e-RaktKosh's UI.

## India Map
Do NOT use an AI-generated or manually approximated India map.

Use a real accurate geographic India map with current state/UT boundaries, preferably SVG or GeoJSON.

Required:
- accurate outline
- accurate state/UT boundaries
- clickable states
- hover state
- selected state
- responsive layout

## Default India View
Show the full India map and dynamic statistics calculated from the dataset:
- Total Blood Banks
- States / UTs Covered
- Districts Covered
- Cities Covered

Do not hardcode fake values.

## State Interaction
Every supported state/UT should be clickable.

On state selection:
1. Highlight the state.
2. Focus/zoom to it where practical.
3. Filter blood-bank markers to that state.
4. Update statistics.
5. Update the information panel.
6. Clearly show the selected state.

State statistics should be calculated from the dataset. Do not copy e-RaktKosh numbers.

## Map Markers
Use actual CSV Latitude/Longitude.

Do not generate coordinates.

Validate coordinates and exclude null, malformed, 0,0, or clearly out-of-India coordinates from the map.

Records with missing/invalid coordinates must still remain searchable and counted in directory statistics.

## Data Normalization
Internally normalize state-name variations where needed for map/filter matching, e.g.:
- NCT of Delhi → Delhi
- Orissa → Odisha
- Jammu and Kashmir → Jammu & Kashmir

Do not unnecessarily alter original displayed source values.

## Performance
Approximately 2,823 records exist.

Do NOT put the entire dataset directly into JSX.

Prefer a separate static JSON asset, lazy-loaded JSON, or another suitable existing mechanism.

Avoid:
- parsing the dataset on every render
- thousands of unnecessary React components
- expensive SVG markers
- duplicated dataset copies

Use clustering/efficient rendering/viewport rendering where appropriate.

## Search
Network search should work across the entire dataset for:
- Blood Bank Name
- State
- District
- City
- Pincode

Example: `Pune` should return relevant Pune records.

Selecting a search result should:
1. switch to its state
2. focus/zoom to its coordinates if valid
3. show its details

## Filters
Useful lightweight filters:
- State
- District
- City

Do not overload the UI.

## Hierarchy
INDIA
↓
STATE
↓
DISTRICT / CITY
↓
BLOOD BANK

Example:
India → Maharashtra → Pune → individual blood bank.

## Blood Bank Details
Show available fields such as:
- Blood Bank Name
- City
- District
- State
- Address
- Pincode
- Contact
- Mobile
- Helpline
- Email
- Website
- Category
- Service Time
- Blood Component Available
- Apheresis

Do not show empty fields or fabricate information.

## Visual Direction
LifeLink identity:
- premium healthcare
- dark theme
- blood-red accent
- network/connection visual language
- clean open composition
- restrained glow
- subtle animation

Avoid generic GIS dashboards, excessive cards/red/motion, AI-terminal styling, or copied e-RaktKosh design.

## Responsive
Desktop: map + information/statistics side-by-side.

Mobile: heading → search → filters → map → selected-state statistics → results.

Test:
1920x1080
1440x900
1366x768
1024x768
768x1024
430x932
390x844
375x667

No horizontal overflow.

## Application Safety
Do NOT modify:
- Login
- Register
- Donor Dashboard
- Requester Dashboard
- Hospital Admin Dashboard
- Super Admin Dashboard
- AuthContext
- ProtectedRoute
- authentication
- roles
- existing routes
- unrelated Supabase logic
- unrelated homepage sections

Do not install unnecessary packages.

Do not change the database schema unless explicitly approved.

## Workflow
Before implementation:
1. Inspect current Network implementation.
2. Inspect exact CSV schema.
3. Confirm old demo-data location.
4. Confirm current map/dependencies.
5. Decide data-storage/map architecture.

Then implement ONLY the Network section.

After implementation:
- verify old demo data is gone
- verify real dataset is used
- verify state selection and statistics
- verify search and markers
- verify missing/invalid coordinates
- verify responsive behavior
- run the app
- run `npm run build` if available
- check browser console

Do not claim tests were performed unless actually performed.

## Final Scope
Replace the demo LifeLink Network section with a real, accurate, interactive India blood-bank network powered by the provided dataset.

Everything else in LifeLink should remain as it currently works.
