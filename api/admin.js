// Everything the team does from /create. Each request carries the passcode.
const { handler, UserError } = require('./_lib/http');
const { requirePasscode } = require('./_lib/auth');
const campaign = require('./_lib/campaign');
const greetings = require('./_lib/greetings');
const photos = require('./_lib/photos');
const files = require('./_lib/files');

const state = async loaded => ({ ...(loaded || await campaign.load()), photoStorage: files.connected() });

const ACTIONS = {
  campaign: () => state(),
  saveDraft: async body => { await campaign.saveDraft(body.content); return state(); },
  savePhotos: async body => state(await campaign.savePhotos(body.audiencePhotos)),
  publish: async () => state(await campaign.publish()),
  discard: async () => state(await campaign.discard()),
  uploadPhoto: async body => ({ photo: await photos.upload(body) }),
  history: async () => ({ items: await greetings.history() }),
  update: async body => { await greetings.update(body.id, body.changes, await campaign.published()); return {}; },
  setActive: async body => { await greetings.setActive(body.id, body.active); return {}; },
  delete: async body => { await greetings.remove(body.id); return {}; },
};

module.exports = handler({
  async POST(req) {
    await requirePasscode(req);
    const { action } = req.body;
    if (!Object.hasOwn(ACTIONS, action)) throw new UserError('Unknown request.');
    return ACTIONS[action](req.body);
  },
});
