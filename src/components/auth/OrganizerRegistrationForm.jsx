import { RoleAccountRegistrationForm } from './RoleAccountRegistrationForm';

export const OrganizerRegistrationForm = ({ onBack }) => (
  <RoleAccountRegistrationForm
    role="organizer"
    title="Camp Organizer Registration"
    subtitle="Register to host blood donation camps and coordinate donor attendance"
    submitLabel="Register as Camp Organizer"
    namePlaceholder="e.g. Aarav Sharma"
    emailPlaceholder="organizer@example.com"
    infoNote="Note: You can sign in as soon as you verify your email. Any blood camp you submit stays pending until verified by a Super Admin."
    onBack={onBack}
  />
);
