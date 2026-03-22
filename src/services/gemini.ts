import { GoogleGenAI, Modality, Type } from "@google/genai";
import { AnalysisType } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

export const analyzeDecision = async (title: string, context: string, type: AnalysisType) => {
  const prompt = `
    Decision: ${title}
    Context: ${context}
    Analysis Type: ${type}

    Please provide a detailed analysis. 
    If type is 'pros-cons', provide a list of pros and cons.
    If type is 'table', provide a comparison table.
    If type is 'swot', provide a SWOT analysis (Strengths, Weaknesses, Opportunities, Threats).
    
    Format the output in Markdown.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3.1-pro-preview",
    contents: prompt,
  });

  return response.text;
};

export const generateDecisionImage = async (prompt: string) => {
  const response = await ai.models.generateContent({
    model: 'gemini-3.1-flash-image-preview',
    contents: {
      parts: [{ text: `A conceptual image representing the decision: ${prompt}` }],
    },
    config: {
      imageConfig: {
        aspectRatio: "1:1",
        imageSize: "1K"
      },
    },
  });

  for (const part of response.candidates[0].content.parts) {
    if (part.inlineData) {
      return `data:image/png;base64,${part.inlineData.data}`;
    }
  }
  return null;
};

export const generateDecisionVideo = async (imagePrompt: string, base64Image: string) => {
  // Extract base64 data from data URL
  const base64Data = base64Image.split(',')[1];
  
  let operation = await ai.models.generateVideos({
    model: 'veo-3.1-fast-generate-preview',
    prompt: `Animate this conceptual image representing: ${imagePrompt}`,
    image: {
      imageBytes: base64Data,
      mimeType: 'image/png',
    },
    config: {
      numberOfVideos: 1,
      resolution: '720p',
      aspectRatio: '16:9'
    }
  });

  while (!operation.done) {
    await new Promise(resolve => setTimeout(resolve, 10000));
    operation = await ai.operations.getVideosOperation({ operation });
  }

  const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
  if (!downloadLink) return null;

  const response = await fetch(downloadLink, {
    method: 'GET',
    headers: {
      'x-goog-api-key': process.env.GEMINI_API_KEY!,
    },
  });
  
  const blob = await response.blob();
  return URL.createObjectURL(blob);
};

export const connectLive = (callbacks: any) => {
  return ai.live.connect({
    model: "gemini-2.5-flash-native-audio-preview-12-2025",
    callbacks,
    config: {
      responseModalities: [Modality.AUDIO],
      speechConfig: {
        voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } },
      },
      systemInstruction: "You are a wise decision-making assistant. Help the user think through their choices verbally.",
    },
  });
};
