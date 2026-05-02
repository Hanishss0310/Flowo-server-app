const express = require('express');
const router = express.Router();
const nodemailer = require('nodemailer');
const Subscriber = require('../Models/Subscriber');

// ==========================================
// EMAIL CONFIGURATION
// ==========================================
const EMAIL_USER = 'donotreply.flowo@gmail.com';
const EMAIL_PASS = 'qwav ftmz fdes tpqh';

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: EMAIL_USER,
    pass: EMAIL_PASS,
  },
});

// ==========================================
// EMAIL TEMPLATE
// ==========================================
const createWelcomeEmail = (userEmail) => `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>Welcome to Flowo</title>
  <link href="https://fonts.googleapis.com/css2?family=Syne:wght@700;800&family=DM+Sans:wght@400;500;600&display=swap" rel="stylesheet"/>
</head>
<body style="margin:0;padding:0;background-color:#0b0f1a;font-family:'DM Sans',sans-serif;">

  <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#0b0f1a;padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;">

          <!-- HERO -->
          <tr>
            <td style="
              background: linear-gradient(135deg, #0d1b4b 0%, #122f7a 40%, #1a4fc4 70%, #2563eb 100%);
              border-radius: 20px 20px 0 0;
              padding: 52px 40px 0;
              text-align: center;
              position: relative;
              overflow: hidden;
            ">
              <!-- Logo badge -->
              <div style="
                display:inline-block;
                background:rgba(255,255,255,0.1);
                border:1px solid rgba(255,255,255,0.2);
                border-radius:50px;
                padding:8px 22px;
                margin-bottom:28px;
              ">
                <span style="color:#93c5fd;font-family:'DM Sans',sans-serif;font-size:13px;font-weight:600;letter-spacing:3px;text-transform:uppercase;">Flowo Newsletter</span>
              </div>

              <h1 style="
                font-family:'Syne',sans-serif;
                color:#ffffff;
                font-size:48px;
                font-weight:800;
                margin:0 0 16px;
                line-height:1.1;
                letter-spacing:-1px;
              ">You're in the<br/><span style="
                background:linear-gradient(90deg,#60a5fa,#a5f3fc);
                -webkit-background-clip:text;
                -webkit-text-fill-color:transparent;
                background-clip:text;
              ">Flow. 🌊</span></h1>

              <p style="
                color:#bfdbfe;
                font-size:17px;
                line-height:1.6;
                margin:0 auto 36px;
                max-width:420px;
              ">
                The wait is over — you're officially part of the Flowo family. Get ready for something special.
              </p>

              <!-- Wave divider -->
              <div style="line-height:0;margin-bottom:-2px;">
                <svg viewBox="0 0 600 60" xmlns="http://www.w3.org/2000/svg" style="display:block;width:100%;">
                  <path d="M0,30 C100,60 200,0 300,30 C400,60 500,0 600,30 L600,60 L0,60 Z" fill="#ffffff"/>
                </svg>
              </div>
            </td>
          </tr>

          <!-- BODY -->
          <tr>
            <td style="background:#ffffff;padding:44px 40px 8px;">

              <h2 style="font-family:'Syne',sans-serif;color:#0d1b4b;font-size:24px;font-weight:700;margin:0 0 14px;">Hi there 👋</h2>

              <p style="color:#374151;font-size:16px;line-height:1.7;margin:0 0 16px;">
                Thank you for subscribing to <strong style="color:#1a4fc4;">Flowo</strong>! We're beyond excited to have you with us.
              </p>

              <p style="color:#374151;font-size:16px;line-height:1.7;margin:0 0 32px;">
                Updates will be sent directly to <strong style="color:#1a4fc4;">${userEmail}</strong>.
              </p>

              <!-- Divider -->
              <div style="height:1px;background:linear-gradient(90deg,transparent,#e5e7eb,transparent);margin-bottom:32px;"></div>

              <!-- Stay Tuned card -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="
                background:linear-gradient(135deg,#eff6ff,#e0f2fe);
                border:1px solid #bfdbfe;
                border-radius:16px;
                margin-bottom:32px;
              ">
                <tr>
                  <td style="padding:32px;">
                    <div style="
                      display:inline-block;
                      background:linear-gradient(135deg,#1a4fc4,#0ea5e9);
                      border-radius:10px;
                      padding:10px 14px;
                      margin-bottom:18px;
                      font-size:26px;
                      line-height:1;
                    ">🎁</div>
                    <h3 style="font-family:'Syne',sans-serif;color:#0d1b4b;font-size:22px;font-weight:700;margin:0 0 10px;">Stay Tuned — Big Things Are Coming!</h3>
                    <p style="color:#1e40af;font-size:15px;line-height:1.7;margin:0;">
                      We're cooking up <strong>exclusive offers, jaw-dropping coupons, and special deals</strong> reserved just for our subscribers. You'll be the first to know!
                    </p>
                  </td>
                </tr>
              </table>

              <!-- 3 Perks -->
              <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:36px;">
                <tr>
                  <td width="33%" style="padding:0 6px 0 0;vertical-align:top;">
                    <div style="background:#f9fafb;border-radius:12px;padding:20px;text-align:center;">
                      <div style="font-size:28px;margin-bottom:8px;">💸</div>
                      <p style="font-family:'Syne',sans-serif;color:#0d1b4b;font-size:13px;font-weight:700;margin:0 0 4px;">Hot Deals</p>
                      <p style="color:#6b7280;font-size:12px;line-height:1.5;margin:0;">Members-only discounts every week</p>
                    </div>
                  </td>
                  <td width="33%" style="padding:0 3px;vertical-align:top;">
                    <div style="background:#f9fafb;border-radius:12px;padding:20px;text-align:center;">
                      <div style="font-size:28px;margin-bottom:8px;">🏷️</div>
                      <p style="font-family:'Syne',sans-serif;color:#0d1b4b;font-size:13px;font-weight:700;margin:0 0 4px;">Coupons</p>
                      <p style="color:#6b7280;font-size:12px;line-height:1.5;margin:0;">Exclusive codes before anyone else</p>
                    </div>
                  </td>
                  <td width="33%" style="padding:0 0 0 6px;vertical-align:top;">
                    <div style="background:#f9fafb;border-radius:12px;padding:20px;text-align:center;">
                      <div style="font-size:28px;margin-bottom:8px;">⚡</div>
                      <p style="font-family:'Syne',sans-serif;color:#0d1b4b;font-size:13px;font-weight:700;margin:0 0 4px;">Early Access</p>
                      <p style="color:#6b7280;font-size:12px;line-height:1.5;margin:0;">Be first for new drops & launches</p>
                    </div>
                  </td>
                </tr>
              </table>

              <!-- CTA -->
              <div style="text-align:center;margin-bottom:44px;">
                <a href="https://yourwebsite.com" style="
                  display:inline-block;
                  background:linear-gradient(135deg,#1a4fc4,#2563eb);
                  color:#ffffff;
                  padding:16px 40px;
                  text-decoration:none;
                  border-radius:50px;
                  font-family:'Syne',sans-serif;
                  font-weight:700;
                  font-size:16px;
                  letter-spacing:0.5px;
                  box-shadow:0 8px 24px rgba(37,99,235,0.35);
                ">Explore Flowo →</a>
              </div>

            </td>
          </tr>

          <!-- FOOTER -->
          <tr>
            <td style="
              background:#0d1b4b;
              border-radius:0 0 20px 20px;
              padding:28px 40px;
              text-align:center;
            ">
              <p style="color:#93c5fd;font-size:13px;margin:0 0 8px;font-weight:600;letter-spacing:2px;text-transform:uppercase;">Flowo</p>
              <p style="color:#6b7280;font-size:12px;margin:0 0 12px;line-height:1.6;">
                You're receiving this because you signed up at Flowo.<br/>
                <a href="#" style="color:#60a5fa;text-decoration:none;">Unsubscribe</a> anytime — no hard feelings. 💙
              </p>
              <p style="color:#374151;font-size:11px;margin:0;">© 2025 Flowo. All rights reserved.</p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>

</body>
</html>
`;

// ==========================================
// ROUTES
// ==========================================

// POST /api/newsletter/subscribe
router.post('/subscribe', async (req, res) => {
  const { email } = req.body;

  if (!email) {
    return res.status(400).json({ success: false, message: 'Email is required' });
  }

  try {
    // 1. Duplicate check
    const existingSubscriber = await Subscriber.findOne({ email });
    if (existingSubscriber) {
      return res.status(400).json({ success: false, message: 'You are already subscribed!' });
    }

    // 2. Save to DB
    await Subscriber.create({ email });

    // 3. Send welcome email — isolated so a mail failure won't break the subscription
    try {
      await transporter.sendMail({
        from: `"Flowo Team" <${EMAIL_USER}>`,
        to: email,
        subject: '🌊 Welcome to Flowo — Exclusive Deals Inside!',
        html: createWelcomeEmail(email),
      });
    } catch (emailErr) {
      console.error('Email send failed (subscriber saved):', emailErr);
    }

    return res.status(201).json({
      success: true,
      message: 'Subscribed successfully! Check your inbox.',
    });

  } catch (error) {
    console.error('Subscribe Error:', error);
    return res.status(500).json({ success: false, message: 'Server error. Please try again later.' });
  }
});

// GET /api/newsletter/
router.get('/', async (req, res) => {
  try {
    const subscribers = await Subscriber.find().sort({ subscribedAt: -1 });
    res.status(200).json({ success: true, data: subscribers });
  } catch (error) {
    console.error('Fetch Error:', error);
    res.status(500).json({ success: false, message: 'Server error fetching subscribers' });
  }
});

// DELETE /api/newsletter/:id
router.delete('/:id', async (req, res) => {
  try {
    const subscriber = await Subscriber.findByIdAndDelete(req.params.id);
    if (!subscriber) {
      return res.status(404).json({ success: false, message: 'Subscriber not found' });
    }
    res.status(200).json({ success: true, message: 'Subscriber removed' });
  } catch (error) {
    console.error('Delete Error:', error);
    res.status(500).json({ success: false, message: 'Server error deleting subscriber' });
  }
});

module.exports = router;