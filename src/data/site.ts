export const site = {
  firstName: 'Samuel',
  lastName: 'Michalik',
  email: 'samuel.michalik08@gmail.com',
  palette: 'magenta' as 'magenta' | 'violet' | 'orange',
  indexable: false,
  contactForm: {
    endpoint: 'https://api.web3forms.com/submit',
    accessKey: '7f689cfe-31d7-4bf3-a490-1d03cb95c735',
  },
  socials: [
    { label: 'Instagram', url: 'https://www.instagram.com/sxxmko/' },
    { label: 'GitHub', url: 'https://github.com/flashayy' },
  ],
} as const;

export const fullName = `${site.firstName} ${site.lastName}`;
