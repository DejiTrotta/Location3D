import { GoogleGenerativeAI } from '@google/generative-ai';
import fs from 'fs';

export class GeminiService {
  constructor() {
    this.apiKey = process.env.GEMINI_API_KEY;
    if (!this.apiKey) {
      console.warn('GEMINI_API_KEY environment variable is not set');
      return;
    }
    
    this.genAI = new GoogleGenerativeAI(this.apiKey);
    this.model = this.genAI.getGenerativeModel({ model: 'gemini-1.5-flash' });
  }

  async analyzeImage(imagePath, context) {
    try {
      // Read image file
      const imageData = fs.readFileSync(imagePath);
      const base64Image = imageData.toString('base64');

      const prompt = `
You are an AI assistant helping to locate a person in a crowd. Analyze this image and provide detailed information about the target person.

Target Person: ${context.targetPerson}
Description: ${context.description || 'No additional description provided'}

Please analyze the image and provide:
1. Can you see the target person in this image? (yes/no)
2. If yes, describe their exact location relative to the camera (e.g., "center-left, 20 meters away, near the red tent")
3. What is their current activity/pose?
4. What landmarks or distinctive features are near them?
5. Estimate the distance from camera to target (in meters)
6. Estimate the crowd density around them (low/medium/high)
7. Confidence level (0-100) in your identification

Respond in JSON format with these fields:
{
  "targetFound": boolean,
  "location": "relative position description",
  "activity": "what they're doing",
  "landmarks": ["list of nearby landmarks"],
  "distance": number,
  "crowdDensity": "low/medium/high",
  "confidence": number,
  "additionalNotes": "any other relevant observations"
}
`;

      const result = await this.model.generateContent([
        prompt,
        {
          inlineData: {
            data: base64Image,
            mimeType: 'image/jpeg'
          }
        }
      ]);

      const response = await result.response;
      const text = response.text();
      
      // Try to parse JSON response
      try {
        const analysis = JSON.parse(text);
        return analysis;
      } catch (parseError) {
        // If JSON parsing fails, return structured response
        return {
          targetFound: text.toLowerCase().includes('yes'),
          location: 'Unable to parse location',
          activity: 'Unable to determine',
          landmarks: [],
          distance: 0,
          crowdDensity: 'unknown',
          confidence: 0,
          additionalNotes: text,
          rawResponse: text
        };
      }
    } catch (error) {
      console.error('Error analyzing image:', error);
      throw new Error(`Failed to analyze image: ${error.message}`);
    }
  }

  async analyzeAudio(audioPath, context) {
    try {
      // Note: Gemini doesn't directly support audio analysis in the current API
      // This would need to be implemented with a speech-to-text service first
      // For now, we'll return a placeholder response
      
      return {
        transcription: 'Audio transcription not yet implemented',
        analysis: {
          locationHints: [],
          confidence: 0,
          notes: 'Audio analysis requires additional speech-to-text integration'
        },
        confidence: 0
      };
    } catch (error) {
      console.error('Error analyzing audio:', error);
      throw new Error(`Failed to analyze audio: ${error.message}`);
    }
  }

  async chatWithContext(message, context) {
    try {
      const systemPrompt = `
You are an AI assistant helping to locate a person in a crowd. You have access to multiple data sources including camera sightings, voice notes, and previous chat history.

Target Person: ${context.targetPerson}
Description: ${context.description || 'No additional description provided'}

Available Data:
- Sight Lines: ${context.sightLines.length} camera observations
- Voice Notes: ${context.voiceNotes.length} audio recordings
- Chat History: ${context.chatHistory.length} previous interactions

Your role is to:
1. Analyze all available information
2. Provide strategic suggestions on where to look next
3. Help coordinate the search effort
4. Give directions based on landmarks and relative positions
5. Suggest optimal camera positions for better visibility

Be specific, actionable, and consider the 3D spatial relationships between all observations.
`;

      const chatHistory = context.chatHistory.map(entry => 
        `User: ${entry.userMessage}\nAI: ${entry.aiResponse}`
      ).join('\n\n');

      const sightLinesSummary = context.sightLines.map(sight => 
        `Sight Line: ${sight.analysis.location} (confidence: ${sight.analysis.confidence}%)`
      ).join('\n');

      const fullPrompt = `${systemPrompt}

Previous Chat History:
${chatHistory}

Recent Sight Lines:
${sightLinesSummary}

Current User Message: ${message}

Please provide a helpful response with specific suggestions for finding the target person. Include:
1. Analysis of current situation
2. Specific directions or locations to check
3. Suggested camera positions
4. Any patterns you notice in the data

Respond in JSON format:
{
  "response": "your main response text",
  "suggestions": ["suggestion 1", "suggestion 2", "suggestion 3"],
  "nextSteps": ["step 1", "step 2", "step 3"],
  "confidence": number
}`;

      const result = await this.model.generateContent(fullPrompt);
      const response = await result.response;
      const text = response.text();

      try {
        const parsed = JSON.parse(text);
        return parsed;
      } catch (parseError) {
        return {
          response: text,
          suggestions: ['Continue searching based on previous observations'],
          nextSteps: ['Review all sight lines for patterns'],
          confidence: 50
        };
      }
    } catch (error) {
      console.error('Error in chat:', error);
      throw new Error(`Failed to process chat: ${error.message}`);
    }
  }
}
