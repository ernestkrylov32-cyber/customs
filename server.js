const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// не больше 5 заявок в час с одного IP
const hits = new Map();
function tooMany(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter(t => now - t < 3600e3);
  list.push(now);
  hits.set(ip, list);
  return list.length > 5;
}

app.post('/api/order', async (req, res) => {
  const ip = req.headers['x-forwarded-for'] || req.ip;
  if (tooMany(ip)) return res.status(429).json({ error: 'Слишком много заявок, попробуйте позже' });

  const clean = v => String(v || '').trim().slice(0, 1500);
  const b = req.body || {};
  if (b.website) return res.json({ ok: true });

  const o = { name: clean(b.name), contact: clean(b.contact), base: clean(b.base), idea: clean(b.idea), budget: clean(b.budget) };
  if (!o.name || !o.contact || !o.idea) {
    return res.status(400).json({ error: 'Заполните имя, контакт и описание' });
  }

  const text =
    `Новая заявка с сайта әйбат кастом\n\n` +
    `Имя: ${o.name}\nКонтакт: ${o.contact}\n` +
    `Базовая модель: ${o.base || '—'}\nБюджет: ${o.budget || '—'}\n\nЧто хотят сделать:\n${o.idea}`;
  console.log(text);

  const key = process.env.RESEND_API_KEY, to = process.env.MAIL_TO;
  if (!key || !to) {
    console.error('Не заданы RESEND_API_KEY или MAIL_TO');
    return res.status(500).json({ error: 'Почта не настроена. Напишите в Telegram @KrlvEr' });
  }

  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: 'әйбат кастом <onboarding@resend.dev>',
        to: [to],
        subject: `Новая заявка от ${o.name}`,
        text
      })
    });
    if (!r.ok) throw new Error(`Resend ${r.status}: ${await r.text()}`);
    res.json({ ok: true });
  } catch (e) {
    console.error('Ошибка отправки почты:', e.message);
    res.status(500).json({ error: 'Не удалось отправить. Напишите в Telegram @KrlvEr' });
  }
});

app.listen(PORT, () => console.log(`Сайт запущен на порту ${PORT}`));