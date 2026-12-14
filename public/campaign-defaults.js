// Starting content for the campaign. Edited text is saved on the server from /create.
// Shared by the browser and the API, so both always fall back to the same words.
(function (root) {
  const defaults = {
    opening: {
      title: 'TCL Wrapped',
      year: '2026',
      tagline: 'A year of progress, possibilities and shared moments.',
    },
    audiences: {
      staff: {
        headline: 'You made a difference.',
        message: 'Behind every milestone this year were people who showed up, gave their best and made things happen.\nYour dedication, creativity and contributions have helped shape our journey. Thank you for everything you do and for being an important part of the TechSpecialist team.',
      },
      client: {
        headline: 'Thank you for believing in us.',
        message: 'Your trust and confidence have given us the opportunity to turn challenges into solutions and possibilities into meaningful progress.\nWe truly value the relationship we have built, and we appreciate the opportunity to work alongside you throughout 2026.',
      },
      partner: {
        headline: 'Better, together.',
        message: 'Great things happen when people come together with a shared vision.\nYour collaboration, support and commitment have been a meaningful part of our journey this year. We truly value our partnership and the possibilities we continue to create together.',
      },
    },
    reflection: {
      headline: 'A year worth celebrating.',
      text: 'The people. The moments. The progress we made together.',
    },
    closing: {
      headline: 'Here’s to what’s next.',
      greeting: 'Happy Holidays!',
      year: '2027',
      wish: 'May this season bring you rest, joy and beautiful moments with the people who matter most.\nWishing you good health, new opportunities and a fulfilling year ahead.',
      signoff: 'With warm wishes,',
      from: 'TechSpecialist Consulting Limited',
    },
    audiencePhotos: { staff: [], client: [], partner: [] },
  };
  // Links made before the redesign used one "Client / Partner" group and stored no headline.
  defaults.legacyClientHeadline = 'Thank you for your partnership.';

  // "Dear Ada Obi," reads naturally for a person. An organisation is greeted as the people in it.
  const ORGANISATION = /\b(ltd|limited|plc|llc|inc|incorporated|gmbh|company|corporation|corp|group|bank|foundation|ministry|agency|commission|council|university|institute|association|associates|consulting|services|solutions|technologies|holdings|enterprises)\b/i;
  // Staff, clients and partners each have photographs of their own.
  defaults.photosFor = (campaign, audience) => campaign.audiencePhotos?.[audience] || [];
  defaults.salutation = (audience, name) => (audience !== 'staff' && ORGANISATION.test(name || '')
    ? { lead: 'To our friends at', name }
    : { lead: 'Dear', name: `${name || 'friend'},` });

  if (typeof module === 'object' && module.exports) module.exports = defaults;
  else root.CAMPAIGN_DEFAULTS = defaults;
})(this);
