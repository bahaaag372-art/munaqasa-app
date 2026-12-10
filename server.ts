import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'munaqasa-api' });
  });

  // 1. AI Smart Request Parser
  app.post('/api/ai/parse-request', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'ميزة الذكاء الاصطناعي تتطلب تفعيل GEMINI_API_KEY في إعدادات البيئة.',
      });
      return;
    }

    try {
      const { text, categories } = req.body as {
        text?: string;
        categories?: Array<{ id: string; name: string; questions: Array<{ id: string; label: string; options: string[] }> }>;
      };

      if (!text || !text.trim()) {
        res.status(400).json({ error: 'يرجى كتابة وصف الطلب أولاً.' });
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `أنت مساعد ذكي لمنصة "مناقصة" في سوريا. حوّل النص التالي من الزبون إلى طلب منظم:
النص: "${text}"
التصنيفات المتاحة: ${JSON.stringify(categories ?? [])}
اختر أنسب categoryId وأفضل عنوان مختصر وواضح باللهجة العربية المهنية، وحدد المستوى tier1 (طلب صغير) أو tier2 (متوسط) أو tier3 (كبير/جملة)، واقترح إجابات مطابقة لأسئلة التصنيف المختار.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              categoryId: { type: Type.STRING },
              title: { type: Type.STRING },
              suggestedTier: { type: Type.STRING },
              cleanNotes: { type: Type.STRING },
              answers: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    questionId: { type: Type.STRING },
                    answer: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      console.error('AI parse-request error:', err);
      res.status(500).json({ error: 'تعذر تحليل الطلب عبر الذكاء الاصطناعي حالياً.' });
    }
  });

  // 2. AI Merchant Quote Polisher
  app.post('/api/ai/polish-quote', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'ميزة الذكاء الاصطناعي تتطلب تفعيل GEMINI_API_KEY في إعدادات البيئة.',
      });
      return;
    }

    try {
      const { price, currency, deliveryLabel, warranty, notes, requestTitle } = req.body;
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `صغ ملاحظات عرض سعر احترافية وواضحة ومقنعة لتاجر سوري على منصة مناقصة (بدون أي أرقام هواتف أو روابط خارجية).
الطلب: ${requestTitle ?? ''}
السعر: ${price} ${currency}
مدة التنفيذ: ${deliveryLabel}
الكفالة: ${warranty}
ملاحظات التاجر الأولية: ${notes ?? 'توريد وتركيب وفق المواصفات'}
أعد صياغة الملاحظات في سطرين واضحين ومباشرين باللغة العربية.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              polishedNotes: { type: Type.STRING },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      console.error('AI polish-quote error:', err);
      res.status(500).json({ error: 'تعذر تحسين صياغة العرض حالياً.' });
    }
  });

  // 3. AI Quote Comparison Helper
  app.post('/api/ai/compare-quotes', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'ميزة الذكاء الاصطناعي تتطلب تفعيل GEMINI_API_KEY في إعدادات البيئة.',
      });
      return;
    }

    try {
      const { requestTitle, quotes } = req.body;
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `قارن بين عروض الأسعار التالية للزبون على منصة مناقصة للطلب: "${requestTitle}".
العروض: ${JSON.stringify(quotes)}
لخّص الفروقات الجوهرية (السعر، السرعة، الكفالة، التوثيق) في نقاط عملية قصيرة باللغة العربية تساعد الزبون على اتخاذ القرار الأنسب.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              bestValueMerchant: { type: Type.STRING },
              fastestMerchant: { type: Type.STRING },
              keyTradeoffs: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      console.error('AI compare-quotes error:', err);
      res.status(500).json({ error: 'تعذر إنشاء ملخص المقارنة حالياً.' });
    }
  });

  // 4. AI Anti-Bypass & Anomaly Flagging
  app.post('/api/ai/flag-anomaly', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'ميزة الذكاء الاصطناعي تتطلب تفعيل GEMINI_API_KEY في إعدادات البيئة.',
      });
      return;
    }

    try {
      const { snippet, contextType } = req.body;
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `قيّم النص التالي في سوق عروض أسعار لاكتشاف محاولات التحايل (تجاوز التواصل داخل التطبيق، كتابة أرقام هاتف بالحروف، أو عروض وهمية/سبام).
السياق: ${contextType ?? 'chat_or_quote'}
النص: "${snippet}"`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isSuspicious: { type: Type.BOOLEAN },
              severity: { type: Type.STRING },
              reason: { type: Type.STRING },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      res.json(parsed);
    } catch (err) {
      console.error('AI flag-anomaly error:', err);
      res.status(500).json({ error: 'تعذر فحص التنبيه بالذكاء الاصطناعي.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Munaqasa server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
