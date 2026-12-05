import { RoleAccountRegistrationForm } from './RoleAccountRegistrationForm';

export const RequesterRegistrationForm = ({ onBack }) => (
  <RoleAccountRegistrationForm
    role="requester"
    title="Requester Registration"
    subtitle="Register to locate blood banks and request urgent donor assistance"
    submitLabel="Register as Blood Requester"
    namePlaceholder="e.g. Priya Patel"
    emailPlaceholder="priya@example.com"
    onBack={onBack}
  />
);
