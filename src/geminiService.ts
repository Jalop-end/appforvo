import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";
import { VOCABULARY_DATA, VocabularyItem } from "./vocabulary";

const apiKey = process.env.GEMINI_API_KEY || "";
const ai = new GoogleGenAI({ apiKey });

export interface QuizQuestion {
  id: string;
  type: 'multiple-choice' | 'fill-in-the-blank' | 'matching' | 'sentence-construction';
  question: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
  wordId: number;
}

export async function generateQuiz(count: number = 5): Promise<QuizQuestion[]> {
  // Select random words for the quiz
  const shuffled = [...VOCABULARY_DATA].sort(() => 0.5 - Math.random());
  const selectedWords = shuffled.slice(0, count);

  const prompt = `Generate a sophisticated vocabulary quiz with ${count} questions based on these words:
  ${JSON.stringify(selectedWords.map(w => ({ term: w.term, definition: w.definition, example: w.exampleSentence })))}

  For each word, create ONE question of a random type:
  - 'multiple-choice': A challenging scenario or definition check.
  - 'fill-in-the-blank': A sentence where the word is missing.
  - 'matching': Match the word to a complex synonym or nuanced definition.
  - 'sentence-construction': Provide a context and ask which word fits best (but format as multiple choice).

  Return a JSON array of objects with the following schema:
  {
    "id": "string",
    "type": "multiple-choice" | "fill-in-the-blank" | "matching" | "sentence-construction",
    "question": "string",
    "options": ["string"], // only for multiple-choice or sentence-construction
    "correctAnswer": "string",
    "explanation": "string",
    "wordId": number // the ID from the input data
  }`;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview", // Using flash-preview for better JSON schema support
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              id: { type: Type.STRING },
              type: { type: Type.STRING },
              question: { type: Type.STRING },
              options: { type: Type.ARRAY, items: { type: Type.STRING } },
              correctAnswer: { type: Type.STRING },
              explanation: { type: Type.STRING },
              wordId: { type: Type.NUMBER }
            },
            required: ["id", "type", "question", "correctAnswer", "explanation", "wordId"]
          }
        }
      }
    });

    const text = response.text || "[]";
    return JSON.parse(text);
  } catch (error) {
    console.error("Error generating quiz:", error);
    return [];
  }
}

export async function getChatResponse(messages: { role: 'user' | 'model', text: string }[]) {
  try {
    // Skip the first greeting message to ensure history starts with a user message
    const historyMessages = messages.length > 1 ? messages.slice(1, -1) : [];
    
    const history = historyMessages.map(m => ({
      role: m.role,
      parts: [{ text: m.text }]
    }));

    const chat = ai.chats.create({
      model: "gemini-3-flash-preview",
      config: {
        systemInstruction: `You are a sophisticated English vocabulary tutor. You have access to a specific list of 205 words related to AI, technology, business, and general advanced English. 
        Your goal is to help the user master these words. 
        - Always provide clear, nuanced explanations.
        - Use example sentences.
        - Be encouraging and professional.
        
        Vocabulary Context: ${JSON.stringify(VOCABULARY_DATA.slice(0, 50))}... (and 150 more words).`
      },
      history: history
    });

    const lastMessage = messages[messages.length - 1].text;
    const response = await chat.sendMessage({ message: lastMessage });
    return response.text;
  } catch (error) {
    console.error("Chat error:", error);
    return "I'm sorry, I encountered an error processing your request.";
  }
}

export async function getThinkingAnalysis(word: string) {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.1-pro-preview",
      contents: `Provide a deep, multifaceted linguistic and contextual analysis of the word "${word}" within the context of modern technology and business. 
      Discuss its etymology (briefly), common collocations, subtle nuances, and how it's used in professional environments today.`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH }
      }
    });
    return response.text;
  } catch (error) {
    console.error("Thinking analysis error:", error);
    return "I'm sorry, I couldn't generate the analysis at this time.";
  }
}
