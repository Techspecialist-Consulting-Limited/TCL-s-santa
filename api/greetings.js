// Public reading of one greeting, and creation by the team.
//   GET  /api/greetings?id=xxxx            -> the greeting and published campaign content
//   GET  /api/greetings                    -> published campaign content only
//   POST /api/greetings { passcode, items } -> { ids }
const { handler, UserError } = require('./_lib/http');
const { requirePasscode } = require('./_lib/auth');
const campaign = require('./_lib/campaign');
const greetings = require('./_lib/greetings');

module.exports = handler({
  async GET(req) {
    const id = req.query.id;
    if (id === undefined) {
      // A link that names nobody shows no audience's photographs.
      const { opening, reflection, closing } = await campaign.published();
      return { campaign: { opening, reflection, closing, photos: [] } };
    }
    const record = await greetings.get(String(id));
    if (!record) throw new UserError('Greeting not found.', 404);
    if (record.active === false) throw new UserError('Greeting no longer available.', 410);
    return greetings.view(record, await campaign.published());
  },

  async POST(req) {
    await requirePasscode(req);
    return { ids: await greetings.create(req.body.items, await campaign.published()) };
  },
});
