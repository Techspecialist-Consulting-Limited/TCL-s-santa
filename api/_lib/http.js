// Errors whose message is safe to show to the person using the page.
class UserError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

const handler = methods => async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const run = methods[req.method];
  if (!run) {
    res.setHeader('Allow', Object.keys(methods).join(', '));
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  try {
    return res.status(200).json(await run(req));
  } catch (err) {
    if (err instanceof UserError) return res.status(err.status).json({ error: err.message });
    console.error(err);
    return res.status(500).json({ error: 'Something went wrong on the server. Try again.' });
  }
};

module.exports = { UserError, handler };
