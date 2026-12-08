// National organisations that collect surplus food. Only websites that were checked are listed:
// phone numbers change often, so ask each organisation directly for the current contact for your area.
export type Org = { id: string; name: string; site: string; about: 'rha' | 'fi' | 'fssai' };

export const NATIONAL_ORGS: Org[] = [
  { id: 'rha', name: 'Robin Hood Army', site: 'https://robinhoodarmy.com', about: 'rha' },
  { id: 'fi', name: 'Feeding India', site: 'https://www.feedingindia.org', about: 'fi' },
  { id: 'fssai', name: 'FSSAI “Share Food” portal', site: 'https://sharefood.fssai.gov.in', about: 'fssai' },
];
