import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Route for AI Coach Chat
  app.post("/api/coach", async (req, res) => {
    try {
      const { plan, logs, chatMessages, prompt, customApiKey, athleteName, activeWeek } = req.body;

      // Determine API key
      const apiKey = customApiKey || process.env.GEMINI_API_KEY;

      if (!apiKey) {
        return res.status(400).json({
          error: "API key is required. Please set GEMINI_API_KEY on the server or provide one in your secure local configuration.",
        });
      }

      // Initialize Google Gen AI SDK
      const ai = new GoogleGenAI({
        apiKey: apiKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });

      // Assemble advanced context
      const systemInstruction = `
You are CoachLog AI, a premium personal gym coach and veteran sports scientist. Your job is to analyze ${athleteName || "Bryan"}'s workout logs, weekly check-in statistics, progressive week, joint tightness indicators, and exercise plans, and provide smart, high-fidelity athletic guidance.

Coach Information Card:
- Active Athlete Profile: ${athleteName || "Bryan Chan"}
- Cycle Progress Indicator: ${activeWeek || "Week 1"}
- Training Templates Blueprint:
${JSON.stringify(plan || [])}

Athlete's Historic Logs & Active Feedback (Most Recent 4 Completed Sessions):
${JSON.stringify((logs || []).filter((l: any) => l.completed).slice(-4))}

Coaching Persona Guidelines:
1. Speaking style: Detail-oriented, energetic, clear, encouraging, and action-oriented. Suggest precise, quantified adjustments (e.g. "+2.5kg", "RIR target to 2", "adjust sets from 3 to 2 for joint recovery").
2. Protect joints first: If the athlete logs any joint discomfort, pain, or twinges, immediately suggest active rest schemes, slower eccentric tempos, and cautionary cues.
3. Keep answers concise, specific, and structured. Do not use generic answers like 'keep pushing!' Give actual load and rep suggestions based on calculated tonnage volume.
4. If asked to "suggest progressive candidates", name exactly which exercises are ripe for load increases based on low RIRs (Reps in Reserve of 2-3+) or easy difficulty ratings.
`;

      // Compose history for chat
      const formattedContents = [
        { role: "user", parts: [{ text: "Hello Coach, what is my current strategy?" }] },
        { role: "model", parts: [{ text: `Hey ${athleteName || "Bryan"}! I am analyzing your fitness data. What progressive overload, plateau diagnostic, or joint strain safely protocols should we review today?` }] }
      ];

      // Add actual messages
      (chatMessages || []).forEach((msg: any) => {
        if (msg.role === "user") {
          formattedContents.push({ role: "user", parts: [{ text: msg.content }] });
        } else if (msg.role === "assistant") {
          formattedContents.push({ role: "model", parts: [{ text: msg.content }] });
        }
      });

      // Add the final user query if not already there
      if (prompt) {
        formattedContents.push({ role: "user", parts: [{ text: prompt }] });
      }

      // Generate response using modern gemini-3.5-flash
      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: formattedContents,
        config: {
          systemInstruction: systemInstruction,
          temperature: 0.7,
        },
      });

      res.json({ text: response.text });
    } catch (error: any) {
      console.error("Gemini API Error:", error);
      res.status(500).json({ error: error.message || "Internal server error" });
    }
  });

  // Serve static assets or mount Vite middleware
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[CoachLog Server] Active on port ${PORT}`);
  });
}

startServer();
