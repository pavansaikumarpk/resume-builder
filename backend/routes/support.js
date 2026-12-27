const express = require('express');
const { rateLimit } = require('express-rate-limit');
const mongoose = require('mongoose');
const { z } = require('zod');
const mailbox = 'nahg9957@gmail.com';
const ticket = z
  .object({
    id: z.string().uuid(),
    message: z
      .string()
      .trim()
      .min(1)
      .max(1500)
      .refine((v) => !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(v)),
    email: z.union([z.literal(''), z.string().max(254).email()]),
  })
  .strict();
const schema = new mongoose.Schema(
  { _id: String, email: String, message: String, createdAt: Date, forwarded: Boolean, expireAt: Date },
  { collection: 'supportmessages', versionKey: false },
);
schema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });
const Ticket = mongoose.model('SupportMessage', schema);

async function forward({ message, email }) {
  if (!process.env.SUPPORT_GMAIL_APP_PASSWORD) return false;
  const mail = require('nodemailer').createTransport({
    service: 'gmail',
    auth: { user: mailbox, pass: process.env.SUPPORT_GMAIL_APP_PASSWORD },
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 8000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  const result = await mail.sendMail({
    from: mailbox,
    to: mailbox,
    subject: 'HaveResume support request',
    text:
      'Visitor message (unverified)\n\n' + message + '\n\nReply address: ' + (email || 'None supplied'),
    ...(email ? { replyTo: { address: email, name: 'HaveResume visitor' } } : {}),
  });
  return result.accepted.length > 0;
}
function createRouter(model = Ticket, notify = forward) {
  const router = express.Router();
  router.post(
    '/',
    rateLimit({ windowMs: 900000, limit: 5 }),
    express.json({ limit: '12kb' }),
    async (req, res) => {
      const parsed = ticket.safeParse(req.body);
      if (!parsed.success) return res.sendStatus(400);
      const { id, ...fields } = parsed.data;
      try {
        const saved = await model.updateOne(
          { _id: id },
          {
            $setOnInsert: {
              ...fields,
              forwarded: false,
              createdAt: new Date(),
              expireAt: new Date(Date.now() + 90 * 86400000),
            },
          },
          { upsert: true },
        );
        res.sendStatus(204);
        if (saved.upsertedCount) {
          try {
            if (await notify(fields)) await model.updateOne({ _id: id }, { $set: { forwarded: true } });
          } catch {
            console.warn('Support notification failed. Message retained in support inbox.');
          }
        }
      } catch (e) {
        return res.sendStatus(e.code === 11000 ? 204 : 503);
      }
    },
  );
  return router;
}
module.exports = { createRouter };
