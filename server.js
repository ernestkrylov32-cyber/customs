const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));

// простая защита от спама: не больше 5 заявок в час с одного IP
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
  const { name, contact, base, idea, budget } = req.body || {};
  const order = {
    name: clean(name), contact: clean(contact), base: clean(base),
    idea: clean(idea), budget: clean(budget)
  };

  if (!order.name || !order.contact || !order.idea) {
    return res.status(400).json({ error: 'Заполните имя, контакт и описание' });
  }

  const text =
    `Новая заявка\n\nИмя: ${order.name}\nКонтакт: ${order.contact}\n` +
    `Базовая модель: ${order.base || '—'}\nБюджет: ${order.budget || '—'}\n\nИдея:\n${order.idea}`;
  console.log(text);

  // Уведомление в Telegram (по желанию): задайте TG_TOKEN и TG_CHAT_ID в Render → Environment
  if (process.env.TG_TOKEN && process.env.TG_CHAT_ID) {
    try {
      await fetch(`https://api.telegram.org/bot${process.env.TG_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: process.env.TG_CHAT_ID, text })
      });
    } catch (e) {
      console.error('Telegram error:', e.message);
    }
  }

  res.json({ ok: true });
});

app.listen(PORT, () => console.log(`Сайт запущен на порту ${PORT}`));
